"""Mengambil data titik panas dari NASA FIRMS (Hari Ini, 24 Jam, atau per Tanggal UTC).

Dokumentasi API: https://firms.modaps.eosdis.nasa.gov/api/area/
Membutuhkan variabel lingkungan FIRMS_MAP_KEY (gratis).
"""
import csv
import io
import os
from datetime import date, datetime, timezone

import requests

from services.base import BaseHttpClient, GeoBounds
from services.exceptions import FirmsBelumDikonfigurasi, GagalAmbilHotspot

URL_DASAR = "https://firms.modaps.eosdis.nasa.gov/api/area/csv"
SUMBER_SATELIT_NRT = (
    "VIIRS_NOAA20_NRT",
    "VIIRS_NOAA21_NRT",
    "MODIS_NRT",
)
SUMBER_SATELIT_SP = (
    "VIIRS_NOAA20_SP",
    "VIIRS_NOAA21_SP",
    "MODIS_SP",
)
SUMBER_SATELIT = SUMBER_SATELIT_NRT[0]
TANGGAL_AKHIR_SNPP = "2026-11-02"
TANGGAL_MIN_ARSIP = date(2000, 11, 1)
BATAS_NRT_HARI = 150
TIMEOUT_DETIK = 12


def normalisasi_mode(mode):
    """Menyeragamkan nama mode filter titik panas."""
    teks = str(mode or "24-jam").strip().lower()
    peta = {
        "hari-ini": "hari-ini",
        "hari_ini": "hari-ini",
        "today": "hari-ini",
        "saat-ini": "hari-ini",
        "24-jam": "24-jam",
        "24_jam": "24-jam",
        "24h": "24-jam",
        "24jam": "24-jam",
        "tanggal": "tanggal",
        "date": "tanggal",
    }
    if teks not in peta:
        raise ValueError("Mode filter titik panas tidak valid. Gunakan: hari-ini, 24-jam, atau tanggal.")
    return peta[teks]


def validasi_tanggal(tanggal_str, sekarang_utc=None):
    """Memvalidasi string tanggal YYYY-MM-DD (UTC) dan mengembalikan objek date."""
    teks = str(tanggal_str or "").strip()
    if not teks:
        raise ValueError("Parameter tanggal wajib diisi (format YYYY-MM-DD).")
    try:
        tgl = datetime.strptime(teks, "%Y-%m-%d").date()
    except ValueError as e:
        raise ValueError("Format tanggal harus YYYY-MM-DD.") from e

    acuan = (sekarang_utc or datetime.now(timezone.utc)).date()
    if tgl > acuan:
        raise ValueError("Tanggal tidak boleh melebihi hari ini (UTC).")
    if tgl < TANGGAL_MIN_ARSIP:
        raise ValueError("Tanggal terlalu lama (data arsip dimulai November 2000).")
    return tgl


class NasaFirmsClient(BaseHttpClient):
    """Klien API CSV titik panas satelit NASA FIRMS."""

    def __init__(
        self,
        url_dasar=URL_DASAR,
        sumber_satelit=None,
        timeout_detik=TIMEOUT_DETIK,
        geo=None,
        http_get=None,
    ):
        super().__init__(timeout_detik=timeout_detik, http_get=http_get)
        self.url_dasar = url_dasar
        if sumber_satelit is None:
            self.sumber_satelit = SUMBER_SATELIT_NRT
            self._sumber_kustom = False
        elif isinstance(sumber_satelit, str):
            self.sumber_satelit = (sumber_satelit,)
            self._sumber_kustom = True
        else:
            self.sumber_satelit = tuple(sumber_satelit)
            self._sumber_kustom = True
        self.geo = geo or GeoBounds()

    @staticmethod
    def label_kepercayaan(kode):
        """Mendukung kode VIIRS (l/n/h) maupun angka persen MODIS (0-100)."""
        peta = {"l": "Rendah", "n": "Sedang", "h": "Tinggi"}
        teks = str("" if kode is None else kode).strip().lower()
        if teks in peta:
            return peta[teks]
        try:
            angka = float(teks)
        except ValueError:
            return teks if teks else "Tidak diketahui"
        if angka < 30:
            return "Rendah"
        if angka < 80:
            return "Sedang"
        return "Tinggi"

    @staticmethod
    def _label_satelit(instrument, satellite, sumber_fallback=""):
        instr = str(instrument or "").strip().upper()
        sat = str(satellite or "").strip().upper()
        peta_sat = {
            "N20": "NOAA-20",
            "NOAA-20": "NOAA-20",
            "NOAA20": "NOAA-20",
            "N21": "NOAA-21",
            "NOAA-21": "NOAA-21",
            "NOAA21": "NOAA-21",
            "N": "SNPP",
            "SNPP": "SNPP",
            "A": "Aqua",
            "AQUA": "Aqua",
            "T": "Terra",
            "TERRA": "Terra",
        }
        nama_sat = peta_sat.get(sat, sat)
        if instr and nama_sat:
            return f"{instr} ({nama_sat})"
        if instr:
            return instr
        return sumber_fallback or "VIIRS"

    @staticmethod
    def _parse_waktu_utc(tanggal, jam_hhmm):
        tgl = str(tanggal or "").strip()
        jam = str(jam_hhmm or "").strip().zfill(4)
        if len(jam) != 4 or not jam.isdigit():
            return None
        try:
            return datetime.strptime(f"{tgl} {jam}", "%Y-%m-%d %H%M").replace(tzinfo=timezone.utc)
        except ValueError:
            return None

    @staticmethod
    def _format_waktu_utc(tanggal, jam_hhmm):
        jam = str(jam_hhmm or "").strip().zfill(4)
        if len(jam) == 4 and jam.isdigit():
            return f"{tanggal} {jam[:2]}:{jam[2:]} UTC"
        return f"{tanggal} UTC"

    def _ambil_daftar_sumber(self, daftar_sumber, api_key, day_range, tanggal_str=None):
        daftar_titik = []
        sudah_ada = set()
        gagal = 0
        galat_terakhir = None

        for sumber in daftar_sumber:
            path_tgl = f"/{tanggal_str}" if tanggal_str else ""
            url = f"{self.url_dasar}/{api_key}/{sumber}/{self.geo.bbox_string()}/{day_range}{path_tgl}"
            try:
                teks_csv = self._get_text(url)
                teks_bersih = teks_csv.lstrip("\ufeff")
                baris_pertama = teks_bersih.splitlines()[0] if teks_bersih.strip() else ""
                if "latitude" not in baris_pertama.lower():
                    raise GagalAmbilHotspot("Respons NASA FIRMS tidak valid atau kuota API terlampaui.")
            except requests.RequestException as e:
                gagal += 1
                galat_terakhir = GagalAmbilHotspot("Gagal menghubungi server NASA FIRMS.")
                galat_terakhir.__cause__ = e
                continue
            except GagalAmbilHotspot as e:
                gagal += 1
                galat_terakhir = e
                continue

            pembaca = csv.DictReader(io.StringIO(teks_bersih))
            for baris in pembaca:
                try:
                    lat = float(baris["latitude"])
                    lon = float(baris["longitude"])
                except (KeyError, TypeError, ValueError):
                    continue

                tgl_baris = str(baris.get("acq_date", "")).strip()
                jam_baris = str(baris.get("acq_time", "")).strip()
                waktu_dt = self._parse_waktu_utc(tgl_baris, jam_baris)
                waktu_str = self._format_waktu_utc(tgl_baris, jam_baris)
                satelit_label = self._label_satelit(
                    baris.get("instrument"),
                    baris.get("satellite"),
                    sumber_fallback=sumber,
                )

                lat_b = round(lat, 4)
                lon_b = round(lon, 4)
                kunci = (lat_b, lon_b, waktu_str, satelit_label)
                if kunci in sudah_ada:
                    continue
                sudah_ada.add(kunci)

                frp_mentah = baris.get("frp")
                try:
                    frp = round(float(frp_mentah), 1) if frp_mentah not in (None, "") else None
                except ValueError:
                    frp = None

                kode_conf = str("" if baris.get("confidence") is None else baris.get("confidence")).strip().lower()
                daftar_titik.append({
                    "lat": lat_b,
                    "lon": lon_b,
                    "waktu": waktu_str,
                    "_waktu_dt": waktu_dt,
                    "_acq_date": tgl_baris,
                    "kepercayaan_kode": kode_conf,
                    "kepercayaan": self.label_kepercayaan(baris.get("confidence")),
                    "frp": frp,
                    "satelit": satelit_label,
                })

        if gagal == len(daftar_sumber) and galat_terakhir is not None:
            raise galat_terakhir

        return daftar_titik

    def ambil_hotspot_indonesia(self, mode="24-jam", tanggal=None, sekarang_utc=None):
        """Mengambil titik panas wilayah Indonesia sesuai mode filter NASA FIRMS."""
        mode_norm = normalisasi_mode(mode)
        acuan_utc = sekarang_utc or datetime.now(timezone.utc)
        tgl_obj = validasi_tanggal(tanggal, acuan_utc) if mode_norm == "tanggal" else None

        api_key = os.environ.get("FIRMS_MAP_KEY", "").strip()
        if not api_key:
            raise FirmsBelumDikonfigurasi("API key NASA FIRMS (FIRMS_MAP_KEY) belum diatur.")

        if mode_norm == "hari-ini":
            tgl_str = acuan_utc.strftime("%Y-%m-%d")
            mentah = self._ambil_daftar_sumber(self.sumber_satelit, api_key, 1, tgl_str)
            tersaring = [t for t in mentah if t["_acq_date"] == tgl_str]
        elif mode_norm == "tanggal":
            tgl_str = tgl_obj.strftime("%Y-%m-%d")
            if self._sumber_kustom:
                mentah = self._ambil_daftar_sumber(self.sumber_satelit, api_key, 1, tgl_str)
            else:
                umur_hari = (acuan_utc.date() - tgl_obj).days
                sumber_sp = SUMBER_SATELIT_SP + (("VIIRS_SNPP_SP",) if tgl_str <= TANGGAL_AKHIR_SNPP else ())
                if umur_hari > BATAS_NRT_HARI:
                    mentah = self._ambil_daftar_sumber(sumber_sp, api_key, 1, tgl_str)
                    if not mentah and umur_hari <= 180:
                        mentah = self._ambil_daftar_sumber(SUMBER_SATELIT_NRT, api_key, 1, tgl_str)
                else:
                    mentah = self._ambil_daftar_sumber(SUMBER_SATELIT_NRT, api_key, 1, tgl_str)
                    if not mentah and umur_hari >= 90:
                        mentah = self._ambil_daftar_sumber(sumber_sp, api_key, 1, tgl_str)
            tersaring = [t for t in mentah if t["_acq_date"] == tgl_str]
        else:
            mentah = self._ambil_daftar_sumber(self.sumber_satelit, api_key, 2)
            tersaring = [
                t for t in mentah
                if t["_waktu_dt"] is not None
                and -7200 <= (acuan_utc - t["_waktu_dt"]).total_seconds() <= 24 * 3600
            ]

        hasil = [
            {k: v for k, v in t.items() if not k.startswith("_")}
            for t in tersaring
        ]
        hasil.sort(key=lambda t: t["waktu"], reverse=True)
        return hasil

    def hitung_dalam_radius(self, daftar_titik, lat, lon, radius_km=50.0):
        """Menghitung jumlah titik panas dalam radius tertentu (bawaan 50 km)."""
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


def ambil_hotspot_indonesia(mode="24-jam", tanggal=None, sekarang_utc=None):
    return _default_client.ambil_hotspot_indonesia(
        mode=mode, tanggal=tanggal, sekarang_utc=sekarang_utc
    )


ambil_hotspot_kalimantan = ambil_hotspot_indonesia


def hitung_dalam_radius(daftar_titik, lat, lon, radius_km=50.0):
    return _default_client.hitung_dalam_radius(daftar_titik, lat, lon, radius_km=radius_km)