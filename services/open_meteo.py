"""Mengambil dan merapikan data cuaca dari Open-Meteo (https://open-meteo.com).

Wajib menampilkan atribusi "Weather data by Open-Meteo.com" pada situs.
"""
import requests

from services.base import BaseHttpClient, GeoBounds
from services.exceptions import GagalAmbilData, KoordinatTidakValid

URL = "https://api.open-meteo.com/v1/forecast"
TIMEOUT_DETIK = 10

KONDISI = {
    0: "Cerah", 1: "Cerah berawan", 2: "Berawan sebagian", 3: "Berawan",
    45: "Berkabut", 48: "Berkabut",
    51: "Gerimis ringan", 53: "Gerimis", 55: "Gerimis lebat",
    56: "Gerimis beku", 57: "Gerimis beku",
    61: "Hujan ringan", 63: "Hujan sedang", 65: "Hujan lebat",
    66: "Hujan beku", 67: "Hujan beku",
    71: "Salju ringan", 73: "Salju", 75: "Salju lebat", 77: "Butiran salju",
    80: "Hujan lokal ringan", 81: "Hujan lokal sedang", 82: "Hujan lokal lebat",
    85: "Hujan salju ringan", 86: "Hujan salju lebat",
    95: "Badai petir", 96: "Badai petir dan hujan es", 99: "Badai petir dan hujan es lebat",
}


class OpenMeteoClient(BaseHttpClient):
    """Klien API prakiraan cuaca Open-Meteo."""

    KONDISI = KONDISI

    def __init__(self, url=URL, timeout_detik=TIMEOUT_DETIK, geo=None, http_get=None):
        super().__init__(timeout_detik=timeout_detik, http_get=http_get)
        self.url = url
        self.geo = geo or GeoBounds()

    @classmethod
    def kondisi_dari_kode(cls, kode):
        return cls.KONDISI.get(kode, "Tidak diketahui")

    def validasi_koordinat(self, lat, lon):
        return self.geo.validasi_koordinat(lat, lon)

    def ambil_cuaca_mentah(self, lat, lon):
        """Satu kali panggilan ke Open-Meteo: cuaca saat ini, per jam, dan harian."""
        params = {
            "latitude": lat,
            "longitude": lon,
            "current": (
                "temperature_2m,relative_humidity_2m,precipitation,weather_code,"
                "wind_speed_10m,wind_direction_10m,wind_gusts_10m,"
                "pressure_msl,dew_point_2m,uv_index"
            ),
            "hourly": (
                "temperature_2m,precipitation_probability,precipitation,"
                "relative_humidity_2m,weather_code,uv_index,dew_point_2m,"
                "pressure_msl,wind_direction_10m,wind_gusts_10m"
            ),
            "daily": (
                "weather_code,temperature_2m_max,temperature_2m_min,"
                "precipitation_probability_max,precipitation_sum,"
                "wind_speed_10m_max,sunrise,sunset,uv_index_max,"
                "relative_humidity_2m_mean"
            ),
            "timezone": "auto",
            "forecast_days": 7,
            "past_days": 7,
        }
        try:
            data = self._get_json(self.url, params=params)
        except (requests.RequestException, ValueError) as e:
            raise GagalAmbilData(str(e)) from e
        if not all(k in data for k in ("current", "hourly", "daily")):
            raise GagalAmbilData("Format respons Open-Meteo tidak sesuai.")
        return data

    @staticmethod
    def _ambil(daftar, i):
        return daftar[i] if daftar is not None and 0 <= i < len(daftar) else None

    @classmethod
    def _ambil_utama(cls, current, hourly, kunci, i_jam):
        nilai = current.get(kunci)
        if nilai is not None:
            return nilai
        return cls._ambil(hourly.get(kunci), i_jam)

    @staticmethod
    def _indeks_jam_sekarang(mentah):
        jam_ini = mentah["current"]["time"][:13]
        for i, t in enumerate(mentah["hourly"]["time"]):
            if t[:13] == jam_ini:
                return i
        return 0

    @staticmethod
    def _indeks_hari_ini(mentah):
        hari_ini = mentah["current"]["time"][:10]
        try:
            return mentah["daily"]["time"].index(hari_ini)
        except ValueError:
            return 0

    def ringkas_saat_ini(self, mentah):
        """Cuaca saat ini beserta parameter meteorologi lengkap untuk /api/weather."""
        c, h, d = mentah["current"], mentah["hourly"], mentah["daily"]
        i = self._indeks_jam_sekarang(mentah)
        i_hari = self._indeks_hari_ini(mentah)
        return {
            "waktu": c["time"],
            "zona_waktu": mentah.get("timezone_abbreviation"),
            "suhu": c.get("temperature_2m"),
            "kelembapan": c.get("relative_humidity_2m"),
            "angin": c.get("wind_speed_10m"),
            "curah_hujan": c.get("precipitation"),
            "kode_cuaca": c.get("weather_code"),
            "kondisi": self.kondisi_dari_kode(c.get("weather_code")),
            "peluang_hujan": self._ambil(h.get("precipitation_probability"), i),
            "indeks_uv": self._ambil_utama(c, h, "uv_index", i),
            "titik_embun": self._ambil_utama(c, h, "dew_point_2m", i),
            "tekanan": self._ambil_utama(c, h, "pressure_msl", i),
            "arah_angin": self._ambil_utama(c, h, "wind_direction_10m", i),
            "hembusan_angin": self._ambil_utama(c, h, "wind_gusts_10m", i),
            "terbit": self._ambil(d.get("sunrise"), i_hari),
            "terbenam": self._ambil(d.get("sunset"), i_hari),
        }

    def ringkas_prakiraan(self, mentah, jumlah_jam=48):
        """Prakiraan per jam (mulai jam ini) dan 7 hari untuk /api/forecast."""
        h, d = mentah["hourly"], mentah["daily"]
        mulai = self._indeks_jam_sekarang(mentah)
        per_jam = []
        for i in range(mulai, min(mulai + jumlah_jam, len(h["time"]))):
            kode_jam = self._ambil(h.get("weather_code"), i)
            per_jam.append({
                "waktu": h["time"][i],
                "suhu": self._ambil(h.get("temperature_2m"), i),
                "peluang_hujan": self._ambil(h.get("precipitation_probability"), i),
                "curah_hujan": self._ambil(h.get("precipitation"), i),
                "kode_cuaca": kode_jam,
                "kondisi": self.kondisi_dari_kode(kode_jam) if kode_jam is not None else None,
            })

        per_hari = []
        mulai_hari = self._indeks_hari_ini(mentah)
        for i in range(mulai_hari, min(mulai_hari + 7, len(d["time"]))):
            kode = self._ambil(d.get("weather_code"), i)
            per_hari.append({
                "tanggal": d["time"][i],
                "kode_cuaca": kode,
                "kondisi": self.kondisi_dari_kode(kode),
                "suhu_min": self._ambil(d.get("temperature_2m_min"), i),
                "suhu_maks": self._ambil(d.get("temperature_2m_max"), i),
                "peluang_hujan_maks": self._ambil(d.get("precipitation_probability_max"), i),
                "curah_hujan_total": self._ambil(d.get("precipitation_sum"), i),
                "kelembapan_rata": self._ambil(d.get("relative_humidity_2m_mean"), i),
                "angin_maks": self._ambil(d.get("wind_speed_10m_max"), i),
                "indeks_uv_maks": self._ambil(d.get("uv_index_max"), i),
            })
        return {
            "zona_waktu": mentah.get("timezone_abbreviation"),
            "per_jam": per_jam,
            "per_hari": per_hari,
        }


# Instance bawaan & wrapper kompatibilitas untuk pengujian lama
_default_client = OpenMeteoClient()


def kondisi_dari_kode(kode):
    return _default_client.kondisi_dari_kode(kode)


def validasi_koordinat(lat, lon):
    return _default_client.validasi_koordinat(lat, lon)


def ambil_cuaca_mentah(lat, lon):
    return _default_client.ambil_cuaca_mentah(lat, lon)


def indeks_jam_sekarang(mentah):
    return _default_client._indeks_jam_sekarang(mentah)


def indeks_hari_ini(mentah):
    return _default_client._indeks_hari_ini(mentah)


def ringkas_saat_ini(mentah):
    return _default_client.ringkas_saat_ini(mentah)


def ringkas_prakiraan(mentah, jumlah_jam=48):
    return _default_client.ringkas_prakiraan(mentah, jumlah_jam=jumlah_jam)