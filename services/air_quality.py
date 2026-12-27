"""Mengambil data kualitas udara (US AQI & PM2.5) dari Open-Meteo Air Quality API."""
import requests

from services.base import BaseHttpClient
from services.exceptions import GagalAmbilData

URL_AQI = "https://air-quality-api.open-meteo.com/v1/air-quality"
TIMEOUT_DETIK = 10


class AirQualityClient(BaseHttpClient):
    """Klien Open-Meteo Air Quality API."""

    def __init__(self, url=URL_AQI, timeout_detik=TIMEOUT_DETIK, http_get=None):
        super().__init__(timeout_detik=timeout_detik, http_get=http_get)
        self.url = url

    @staticmethod
    def label_us_aqi(nilai):
        if nilai is None:
            return "Tidak diketahui"
        if nilai <= 50:
            return "Baik"
        if nilai <= 100:
            return "Sedang"
        if nilai <= 150:
            return "Tidak sehat (sensitif)"
        if nilai <= 200:
            return "Tidak sehat"
        if nilai <= 300:
            return "Sangat tidak sehat"
        return "Berbahaya"

    def ambil_kualitas_udara(self, lat, lon):
        params = {
            "latitude": lat,
            "longitude": lon,
            "current": "us_aqi,pm2_5,pm10",
            "timezone": "auto",
        }
        try:
            data = self._get_json(self.url, params=params)
        except (requests.RequestException, ValueError) as e:
            raise GagalAmbilData(str(e)) from e
        c = data.get("current")
        if not isinstance(c, dict):
            raise GagalAmbilData("Format respons kualitas udara tidak sesuai.")
        us_aqi = c.get("us_aqi")
        return {
            "waktu": c.get("time"),
            "zona_waktu": data.get("timezone_abbreviation"),
            "us_aqi": us_aqi,
            "status_aqi": self.label_us_aqi(us_aqi),
            "pm2_5": c.get("pm2_5"),
            "pm10": c.get("pm10"),
        }