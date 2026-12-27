"""Mengambil data titik panas (hotspot) 24 jam terakhir dari NASA FIRMS.

Dokumentasi API: https://firms.modaps.eosdis.nasa.gov/api/area/
Membutuhkan variabel lingkungan FIRMS_MAP_KEY (gratis).
"""
import csv
import io
import os

import requests

from services.base import BaseHttpClient, GeoBounds
from services.exceptions import FirmsBelumDikonfigurasi, GagalAmbilHotspot

URL_DASAR = "https://firms.modaps.eosdis.nasa.gov/api/area/csv"
SUMBER_SATELIT = "VIIRS_SNPP_NRT"
TIMEOUT_DETIK = 12


class NasaFirmsClient(BaseHttpClient):
    """Klien API CSV titik panas satelit NASA FIRMS."""

    def __init__(
        self,
        url_dasar=URL_DASAR,
        sumber_satelit=SUMBER_SATELIT,
        timeout_detik=TIMEOUT_DETIK,
        geo=None,
        http_get=None,
    ):
        super().__init__(timeout_detik=timeout_detik, http_get=http_get)
        self.url_dasar = url_dasar
        self.sumber_satelit = sumber_satelit
        self.geo = geo or GeoBounds()

    @staticmethod
    def label_kepercayaan(kode):
        peta = {"l": "Rendah", "n": "Sedang", "h": "Tinggi"}
        teks = str(kode or "").strip().lower()
        return peta.get(teks, teks if teks else "Tidak diketahui")

    @staticmethod
    def _format_waktu_utc(tanggal, jam_hhmm):
        jam = str(jam_hhmm or "").strip().zfill(4)
        if len(jam) == 4:
            return f"{tanggal} {jam[:2]}:{jam[2:]} UTC"
        return f"{tanggal} UTC"

    def ambil_hotspot_indonesia(self):
        """Mengambil seluruh titik hotspot 24 jam terakhir di wilayah Indonesia."""
        api_key = os.environ.get("FIRMS_MAP_KEY", "").strip()
        if not api_key:
            raise FirmsBelumDikonfigurasi("API key NASA FIRMS (FIRMS_MAP_KEY) belum diatur.")

        url = f"{self.url_dasar}/{api_key}/{self.sumber_satelit}/{self.geo.bbox_string()}/1"
        try:
            teks_csv = self._get_text(url)
        except requests.RequestException as e:
            raise GagalAmbilHotspot("Gagal menghubungi server NASA FIRMS.") from e

        baris_pertama = teks_csv.splitlines()[0] if teks_csv.strip() else ""
        if "latitude" not in baris_pertama.lower():
            raise GagalAmbilHotspot("Respons NASA FIRMS tidak valid atau kuota API terlampaui.")

        pembaca = csv.DictReader(io.StringIO(teks_csv))
        daftar_titik = []
        for baris in pembaca:
            try:
                lat = float(baris["latitude"])
                lon = float(baris["longitude"])
            except (KeyError, TypeError, ValueError):
                continue

            frp_mentah = baris.get("frp")
            try:
                frp = round(float(frp_mentah), 1) if frp_mentah not in (None, "") else None
            except ValueError:
                frp = None

            daftar_titik.append({
                "lat": round(lat, 4),
                "lon": round(lon, 4),
                "waktu": self._format_waktu_utc(baris.get("acq_date", ""), baris.get("acq_time", "")),
                "kepercayaan_kode": str(baris.get("confidence", "")).strip().lower(),
                "kepercayaan": self.label_kepercayaan(baris.get("confidence")),
                "frp": frp,
                "satelit": baris.get("instrument") or "VIIRS",
            })
        return daftar_titik

    def hitung_dalam_radius(self, daftar_titik, lat, lon, radius_km=50.0):
        """Menghitung jumlah titik hotspot dalam radius tertentu (bawaan 50 km)."""
        return sum(
            1 for t in daftar_titik
            if self.geo.jarak_km(lat, lon, t["lat"], t["lon"]) <= radius_km
        )


# Instance bawaan & wrapper kompatibilitas untuk pengujian lama
_default_client = NasaFirmsClient()


def label_kepercayaan(kode):
    return _default_client.label_kepercayaan(kode)


def jarak_km(lat1, lon1, lat2, lon2):
    return GeoBounds.jarak_km(lat1, lon1, lat2, lon2)


def ambil_hotspot_indonesia():
    return _default_client.ambil_hotspot_indonesia()


ambil_hotspot_kalimantan = ambil_hotspot_indonesia


def hitung_dalam_radius(daftar_titik, lat, lon, radius_km=50.0):
    return _default_client.hitung_dalam_radius(daftar_titik, lat, lon, radius_km=radius_km)