"""WeatherGuard - backend Flask.

Alur: browser -> Flask (/api/...) -> cache -> Open-Meteo & NASA FIRMS.
"""
import json
import os
from datetime import datetime, timezone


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
from services.cache import TTLCache

# static_folder="public": saat dijalankan lokal, Flask menampilkan isi folder public
app = Flask(__name__, static_folder="public", static_url_path="")

# Hasil Open-Meteo disimpan 30 menit per lokasi; NASA FIRMS 45 menit; pencarian kota 60 menit
cache_cuaca = TTLCache(ttl_detik=30 * 60)
cache_hotspot = TTLCache(ttl_detik=45 * 60)
cache_pencarian = TTLCache(ttl_detik=60 * 60)
cache_reverse_geocode = TTLCache(ttl_detik=24 * 60 * 60)  # Simpan alamat wilayah selama 24 jam

FOLDER_PROYEK = os.path.dirname(os.path.abspath(__file__))


def muat_lokasi():
    """Membaca daftar kota dari data/lokasi.json."""
    with open(os.path.join(FOLDER_PROYEK, "data", "lokasi.json"), encoding="utf-8") as f:
        return json.load(f)


def ambil_data_cuaca(lat, lon):
    """Mengambil data dari cache; bila tidak ada, memanggil Open-Meteo lalu menyimpannya."""
    kunci = (lat, lon)
    paket = cache_cuaca.ambil(kunci)
    if paket is not None:
        return paket, True
    mentah = om.ambil_cuaca_mentah(lat, lon)
    paket = {
        "data": mentah,
        "diperbarui": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    cache_cuaca.simpan(kunci, paket)
    return paket, False


def ambil_paket_hotspot():
    """Mengambil daftar titik hotspot Indonesia dari cache atau NASA FIRMS."""
    paket = cache_hotspot.ambil("indonesia")
    if paket is not None:
        return paket, True
    titik = firms.ambil_hotspot_indonesia()
    paket = {
        "titik": titik,
        "diperbarui": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    cache_hotspot.simpan("indonesia", paket)
    return paket, False


def jawab_cuaca(ringkas):
    """Pola yang sama untuk /api/weather dan /api/forecast."""
    try:
        lat, lon = om.validasi_koordinat(request.args.get("lat"), request.args.get("lon"))
    except om.KoordinatTidakValid as e:
        return jsonify({"error": str(e)}), 400
    try:
        paket, dari_cache = ambil_data_cuaca(lat, lon)
    except om.GagalAmbilData:
        return jsonify({"error": "Data cuaca belum bisa dimuat. Coba lagi beberapa saat."}), 502
    hasil = ringkas(paket["data"])
    hasil.update({
        "lokasi": {"lat": lat, "lon": lon},
        "diperbarui": paket["diperbarui"],
        "dari_cache": dari_cache,
        "sumber": "Open-Meteo.com",
    })
    return jsonify(hasil)


@app.get("/")
def beranda():
    return app.send_static_file("index.html")


@app.get("/api/health")
def health():
    return jsonify({"status": "ok"})


@app.get("/api/lokasi")
def lokasi():
    return jsonify(muat_lokasi())


@app.get("/api/cari-lokasi")
def cari_lokasi():
    """Mencari kota, kabupaten, atau kecamatan di seluruh Indonesia."""
    kueri = (request.args.get("q") or "").strip()
    if len(kueri) < 2:
        return jsonify([])

    kunci_cache = kueri.lower()
    tersimpan = cache_pencarian.ambil(kunci_cache)
    if tersimpan is not None:
        return jsonify(tersimpan)

    try:
        r = requests.get(
            "https://geocoding-api.open-meteo.com/v1/search",
            params={
                "name": kueri,
                "count": 8,
                "language": "id",
                "format": "json",
                "countryCode": "ID",
            },
            timeout=10,
        )
        r.raise_for_status()
        data = r.json()
    except requests.RequestException:
        return jsonify({"error": "Layanan pencarian lokasi sementara tidak tersedia."}), 502

    hasil = []
    for item in data.get("results") or []:
        nama = item.get("name")
        provinsi = item.get("admin1") or "Indonesia"
        kabupaten = item.get("admin2")
        lat = item.get("latitude")
        lon = item.get("longitude")
        if not nama or lat is None or lon is None:
            continue
        bagian_label = [nama]
        if kabupaten and kabupaten.lower() != nama.lower():
            bagian_label.append(kabupaten)
        bagian_label.append(provinsi)
        hasil.append({
            "nama": nama,
            "provinsi": provinsi,
            "lat": round(float(lat), 4),
            "lon": round(float(lon), 4),
            "label": ", ".join(bagian_label),
        })

    cache_pencarian.simpan(kunci_cache, hasil)
    return jsonify(hasil)


@app.get("/api/weather")
def weather():
    return jawab_cuaca(om.ringkas_saat_ini)


@app.get("/api/forecast")
def forecast():
    return jawab_cuaca(om.ringkas_prakiraan)


@app.get("/api/fire-risk")
def fire_risk():
    try:
        lat, lon = om.validasi_koordinat(request.args.get("lat"), request.args.get("lon"))
    except om.KoordinatTidakValid as e:
        return jsonify({"error": str(e)}), 400
    try:
        paket, dari_cache = ambil_data_cuaca(lat, lon)
    except om.GagalAmbilData:
        return jsonify({"error": "Data cuaca belum bisa dimuat. Coba lagi beberapa saat."}), 502

    # Hitung hotspot dalam radius 50 km bila NASA FIRMS aktif; jika gagal/nonaktif tetap lanjut 5 faktor
    jumlah_hotspot = None
    try:
        paket_hs, _ = ambil_paket_hotspot()
        jumlah_hotspot = firms.hitung_dalam_radius(paket_hs["titik"], lat, lon, radius_km=50.0)
    except (firms.FirmsBelumDikonfigurasi, firms.GagalAmbilHotspot):
        jumlah_hotspot = None

    try:
        hasil = risiko.hitung_kewaspadaan(paket["data"], jumlah_hotspot=jumlah_hotspot)
    except risiko.DataTidakCukup:
        return jsonify({"error": "Data cuaca belum cukup untuk menghitung kewaspadaan karhutla."}), 502

    hasil.update({
        "lokasi": {"lat": lat, "lon": lon},
        "diperbarui": paket["diperbarui"],
        "dari_cache": dari_cache,
        "sumber": "Open-Meteo.com & NASA FIRMS" if jumlah_hotspot is not None else "Open-Meteo.com",
    })
    return jsonify(hasil)


@app.get("/api/hotspots")
def hotspots():
    """Mengembalikan titik panas 24 jam terakhir wilayah Indonesia dari NASA FIRMS."""
    try:
        paket, dari_cache = ambil_paket_hotspot()
    except firms.FirmsBelumDikonfigurasi as e:
        return jsonify({
            "aktif": False,
            "pesan": str(e),
            "titik": [],
            "jumlah": 0,
        }), 200
    except firms.GagalAmbilHotspot as e:
        return jsonify({"error": str(e)}), 502

    return jsonify({
        "aktif": True,
        "wilayah": "Indonesia",
        "rentang": "24 jam terakhir",
        "jumlah": len(paket["titik"]),
        "titik": paket["titik"],
        "diperbarui": paket["diperbarui"],
        "dari_cache": dari_cache,
        "sumber": "NASA FIRMS (VIIRS)",
    })

@app.get("/api/reverse-geocode")
def reverse_geocode():
    """Menerjemahkan koordinat (lat, lon) menjadi nama kecamatan, kota/kabupaten, dan provinsi."""
    try:
        lat, lon = om.validasi_koordinat(request.args.get("lat"), request.args.get("lon"))
    except om.KoordinatTidakValid as e:
        return jsonify({"error": str(e)}), 400

    # Bulatkan 3 desimal (~110 meter) agar pergeseran pin kecil tetap mengenai cache wilayah yang sama
    kunci_cache = (round(lat, 3), round(lon, 3))
    tersimpan = cache_reverse_geocode.ambil(kunci_cache)
    if tersimpan is not None:
        return jsonify(tersimpan)

    try:
        r = requests.get(
            "https://nominatim.openstreetmap.org/reverse",
            params={
                "format": "jsonv2",
                "lat": lat,
                "lon": lon,
                "zoom": 14,
                "accept-language": "id",
            },
            headers={"User-Agent": "WeatherGuard-RPL/1.0"},
            timeout=10,
        )
        r.raise_for_status()
        data = r.json()
    except requests.RequestException:
        return jsonify({"alamat": "Wilayah tidak teridentifikasi (gagal memuat alamat)"}), 200

    addr = data.get("address") or {}
    kecamatan = (
        addr.get("city_district")
        or addr.get("municipality")
        or addr.get("suburb")
        or addr.get("village")
    )
    kota = addr.get("city") or addr.get("county") or addr.get("town")
    provinsi = addr.get("state")

    bagian = []
    for item in (kecamatan, kota, provinsi):
        if item and item not in bagian:
            bagian.append(item)

    alamat = ", ".join(bagian) if bagian else (data.get("display_name") or "Wilayah Indonesia")
    hasil = {
        "kecamatan": kecamatan or "-",
        "kota": kota or "-",
        "provinsi": provinsi or "-",
        "alamat": alamat,
    }
    cache_reverse_geocode.simpan(kunci_cache, hasil)
    return jsonify(hasil)

if __name__ == "__main__":
    app.run(debug=True)