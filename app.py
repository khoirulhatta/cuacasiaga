"""WeatherGuard - backend Flask berbasis OOP.

Alur: browser -> Flask (/api/...) -> WeatherService / LocationService -> TTLCache -> API eksternal.
"""
import os


def _muat_file_env():
    """Membaca variabel dari file .env saat dijalankan secara lokal."""
    folder = os.path.dirname(os.path.abspath(__file__))
    jalur_env = os.path.join(folder, ".env")
    if not os.path.isfile(jalur_env):
        return
    with open(jalur_env, encoding="utf-8") as f:
        for baris in f:
            baris = baris.strip()
            if not baris or baris.startswith("#") or "=" not in baris:
                continue
            kunci, nilai = baris.split("=", 1)
            kunci = kunci.strip()
            nilai = nilai.strip().strip('"').strip("'")
            if kunci:
                os.environ.setdefault(kunci, nilai)


_muat_file_env()

import requests
from flask import Flask, jsonify, request

from services import nasa_firms as firms
from services import open_meteo as om
from services import risiko
from services.air_quality import AirQualityClient
from services.cache import TTLCache
from services.exceptions import (
    DataTidakCukup,
    FirmsBelumDikonfigurasi,
    GagalAmbilData,
    GagalAmbilHotspot,
    KoordinatTidakValid,
)
from services.location import LocationService
from services.weather_service import WeatherService

FOLDER_PROYEK = os.path.dirname(os.path.abspath(__file__))

# Cache terpusat per jenis data
cache_cuaca = TTLCache(ttl_detik=30 * 60)
cache_aqi = TTLCache(ttl_detik=30 * 60)
cache_hotspot = TTLCache(ttl_detik=15 * 60, batas_item=64)
cache_pencarian = TTLCache(ttl_detik=60 * 60)
cache_reverse_geocode = TTLCache(ttl_detik=24 * 60 * 60)

# Instansiasi objek layanan OOP (Dependency Injection)
cuaca_client = om.OpenMeteoClient()
aqi_client = AirQualityClient()
firms_client = firms.NasaFirmsClient()
risiko_calc = risiko.FireRiskCalculator()

weather_service = WeatherService(
    cuaca_client=cuaca_client,
    aqi_client=aqi_client,
    firms_client=firms_client,
    risiko_calc=risiko_calc,
    cache_cuaca=cache_cuaca,
    cache_hotspot=cache_hotspot,
    cache_aqi=cache_aqi,
)
location_service = LocationService(
    path_lokasi=os.path.join(FOLDER_PROYEK, "data", "lokasi.json"),
    cache_pencarian=cache_pencarian,
    cache_reverse=cache_reverse_geocode,
)


def buat_app(layanan_cuaca=None, layanan_lokasi=None):
    """App factory Flask agar mudah dirakit dan diuji."""
    aplikasi = Flask(__name__, static_folder="public", static_url_path="")
    ws = layanan_cuaca or weather_service
    ls = layanan_lokasi or location_service

    def jawab_cuaca(ringkas):
        try:
            lat, lon = ws.cuaca_client.validasi_koordinat(
                request.args.get("lat"), request.args.get("lon")
            )
        except KoordinatTidakValid as e:
            return jsonify({"error": str(e)}), 400
        try:
            paket, dari_cache = ws.ambil_cuaca_dan_meta(lat, lon)
        except GagalAmbilData:
            return jsonify({"error": "Data cuaca belum bisa dimuat. Coba lagi beberapa saat."}), 502

        hasil = ringkas(paket["data"])
        hasil.update({
            "lokasi": {"lat": lat, "lon": lon},
            "diperbarui": paket["diperbarui"],
            "dari_cache": dari_cache,
            "sumber": "Open-Meteo.com",
        })
        return jsonify(hasil)

    @aplikasi.get("/")
    def beranda():
        return aplikasi.send_static_file("index.html")

    @aplikasi.get("/api/health")
    def health():
        return jsonify({"status": "ok"})

    @aplikasi.get("/api/lokasi")
    def lokasi():
        return jsonify(ls.muat_daftar_provinsi())

    @aplikasi.get("/api/cari-lokasi")
    def cari_lokasi():
        kueri = (request.args.get("q") or "").strip()
        try:
            return jsonify(ls.cari_lokasi(kueri))
        except GagalAmbilData as e:
            return jsonify({"error": str(e)}), 502

    @aplikasi.get("/api/weather")
    def weather():
        return jawab_cuaca(ws.cuaca_client.ringkas_saat_ini)

    @aplikasi.get("/api/forecast")
    def forecast():
        return jawab_cuaca(ws.cuaca_client.ringkas_prakiraan)

    @aplikasi.get("/api/air-quality")
    def air_quality():
        try:
            lat, lon = ws.cuaca_client.validasi_koordinat(
                request.args.get("lat"), request.args.get("lon")
            )
        except KoordinatTidakValid as e:
            return jsonify({"error": str(e)}), 400
        try:
            paket, dari_cache = ws.ambil_kualitas_udara_dan_meta(lat, lon)
        except GagalAmbilData:
            return jsonify({"error": "Data kualitas udara belum bisa dimuat."}), 502

        hasil = dict(paket["data"])
        hasil.update({
            "lokasi": {"lat": lat, "lon": lon},
            "diperbarui": paket["diperbarui"],
            "dari_cache": dari_cache,
            "sumber": "Open-Meteo Air Quality API",
        })
        return jsonify(hasil)

    @aplikasi.get("/api/fire-risk")
    def fire_risk():
        try:
            lat, lon = ws.cuaca_client.validasi_koordinat(
                request.args.get("lat"), request.args.get("lon")
            )
        except KoordinatTidakValid as e:
            return jsonify({"error": str(e)}), 400
        try:
            return jsonify(ws.hitung_risiko_lokasi(lat, lon))
        except GagalAmbilData:
            return jsonify({"error": "Data cuaca belum bisa dimuat. Coba lagi beberapa saat."}), 502
        except DataTidakCukup:
            return jsonify({"error": "Data cuaca belum cukup untuk menghitung kewaspadaan karhutla."}), 502

    @aplikasi.get("/api/hotspots")
    def hotspots():
        mode = request.args.get("mode", "24-jam")
        tanggal = request.args.get("tanggal")
        try:
            paket, dari_cache = ws.ambil_paket_hotspot(mode=mode, tanggal=tanggal)
        except ValueError as e:
            return jsonify({"error": str(e)}), 400
        except FirmsBelumDikonfigurasi as e:
            return jsonify({
                "aktif": False,
                "pesan": str(e),
                "titik": [],
                "jumlah": 0,
            }), 200
        except GagalAmbilHotspot as e:
            return jsonify({"error": str(e)}), 502

        return jsonify({
            "aktif": True,
            "wilayah": "Indonesia",
            "mode": paket.get("mode", "24-jam"),
            "tanggal": paket.get("tanggal"),
            "rentang": paket.get("rentang", "24 jam terakhir"),
            "jumlah": len(paket["titik"]),
            "titik": paket["titik"],
            "diperbarui": paket["diperbarui"],
            "dari_cache": dari_cache,
            "sumber": paket.get("sumber", "NASA FIRMS (VIIRS NOAA-20, NOAA-21 & MODIS)"),
        })

    @aplikasi.get("/api/reverse-geocode")
    def reverse_geocode():
        try:
            lat, lon = ls.geo.validasi_koordinat(
                request.args.get("lat"), request.args.get("lon")
            )
        except KoordinatTidakValid as e:
            return jsonify({"error": str(e)}), 400
        return jsonify(ls.reverse_geocode(lat, lon))

    return aplikasi


app = buat_app()

if __name__ == "__main__":
    app.run(debug=True)