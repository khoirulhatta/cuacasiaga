"""Mengambil data titik panas (hotspot) 24 jam terakhir dari NASA FIRMS.

Dokumentasi API: https://firms.modaps.eosdis.nasa.gov/api/area/
Membutuhkan variabel lingkungan FIRMS_MAP_KEY (gratis).
"""
import csv
import io
import math
import os

import requests

URL_DASAR = "https://firms.modaps.eosdis.nasa.gov/api/area/csv"
SUMBER_SATELIT = "VIIRS_SNPP_NRT"
# Kotak batas wilayah seluruh Indonesia: barat, selatan, timur, utara
BBOX_INDONESIA = "94.0,-11.5,141.5,6.5"
TIMEOUT_DETIK = 12


class FirmsBelumDikonfigurasi(Exception):
    """FIRMS_MAP_KEY belum diatur pada environment variables."""


class GagalAmbilHotspot(Exception):
    """NASA FIRMS gagal dihubungi atau respons tidak valid."""


def label_kepercayaan(kode):
    """Mengubah kode kepercayaan VIIRS ('l', 'n', 'h') menjadi teks Indonesia."""
    peta = {
        "l": "Rendah",
        "n": "Sedang",
        "h": "Tinggi",
    }
    teks = str(kode or "").strip().lower()
    if teks in peta:
        return peta[teks]
    return teks if teks else "Tidak diketahui"


def jarak_km(lat1, lon1, lat2, lon2):
    """Menghitung jarak permukaan bumi antara dua koordinat (rumus Haversine)."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _format_waktu_utc(tanggal, jam_hhmm):
    """Mengubah acq_date ('2026-10-25') dan acq_time ('0542') menjadi '2026-10-25 05:42 UTC'."""
    jam = str(jam_hhmm or "").strip().zfill(4)
    if len(jam) == 4:
        return f"{tanggal} {jam[:2]}:{jam[2:]} UTC"
    return f"{tanggal} UTC"


def ambil_hotspot_indonesia():
    """Mengambil seluruh titik hotspot 24 jam terakhir di wilayah Indonesia."""
    api_key = os.environ.get("FIRMS_MAP_KEY", "").strip()
    if not api_key:
        raise FirmsBelumDikonfigurasi("API key NASA FIRMS (FIRMS_MAP_KEY) belum diatur.")

    url = f"{URL_DASAR}/{api_key}/{SUMBER_SATELIT}/{BBOX_INDONESIA}/1"
    try:
        r = requests.get(url, timeout=TIMEOUT_DETIK)
        r.raise_for_status()
        teks_csv = r.text
    except requests.RequestException as e:
        raise GagalAmbilHotspot("Gagal menghubungi server NASA FIRMS.") from e

    # NASA FIRMS terkadang mengembalikan pesan teks error dengan status HTTP 200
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
            "waktu": _format_waktu_utc(baris.get("acq_date", ""), baris.get("acq_time", "")),
            "kepercayaan_kode": str(baris.get("confidence", "")).strip().lower(),
            "kepercayaan": label_kepercayaan(baris.get("confidence")),
            "frp": frp,
            "satelit": baris.get("instrument") or "VIIRS",
        })

    return daftar_titik


# Alias kompatibilitas untuk pengujian yang sudah ada
ambil_hotspot_kalimantan = ambil_hotspot_indonesia


def hitung_dalam_radius(daftar_titik, lat, lon, radius_km=50.0):
    """Menghitung jumlah titik hotspot dalam radius tertentu (bawaan 50 km)."""
    return sum(
        1 for t in daftar_titik
        if jarak_km(lat, lon, t["lat"], t["lon"]) <= radius_km
    )