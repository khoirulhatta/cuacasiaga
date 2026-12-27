"""Kelas dasar untuk validasi geografis dan klien HTTP API eksternal."""
import math

import requests

from services.exceptions import KoordinatTidakValid


class GeoBounds:
    """Batas koordinat wilayah Indonesia dan utilitas jarak permukaan bumi."""

    def __init__(self, lat_min=-11.5, lat_maks=6.5, lon_min=94.0, lon_maks=141.5):
        self.lat_min = lat_min
        self.lat_maks = lat_maks
        self.lon_min = lon_min
        self.lon_maks = lon_maks

    def validasi_koordinat(self, lat, lon):
        """Memeriksa lat/lon lalu membulatkannya ke 2 desimal (dipakai juga sebagai kunci cache)."""
        try:
            lat, lon = float(lat), float(lon)
        except (TypeError, ValueError):
            raise KoordinatTidakValid("Koordinat harus berupa angka.")
        if not (math.isfinite(lat) and math.isfinite(lon)):
            raise KoordinatTidakValid("Koordinat harus berupa angka.")
        if not (self.lat_min <= lat <= self.lat_maks and self.lon_min <= lon <= self.lon_maks):
            raise KoordinatTidakValid("Koordinat di luar wilayah Indonesia.")
        return round(lat, 2), round(lon, 2)

    def bbox_string(self):
        """Format bounding box untuk NASA FIRMS: barat,selatan,timur,utara."""
        return f"{self.lon_min},{self.lat_min},{self.lon_maks},{self.lat_maks}"

    @staticmethod
    def jarak_km(lat1, lon1, lat2, lon2):
        """Menghitung jarak permukaan bumi antara dua koordinat (rumus Haversine)."""
        r = 6371.0
        phi1, phi2 = math.radians(lat1), math.radians(lat2)
        dphi = math.radians(lat2 - lat1)
        dlambda = math.radians(lon2 - lon1)
        a = (
            math.sin(dphi / 2) ** 2
            + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
        )
        return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


class BaseHttpClient:
    """Kelas abstrak untuk klien HTTP GET berbasis requests."""

    def __init__(self, timeout_detik=10, http_get=None):
        self.timeout_detik = timeout_detik
        self._http_get = http_get

    def _panggil_get(self, url, params=None, headers=None):
        pengambil = self._http_get if self._http_get is not None else requests.get
        kwargs = {"timeout": self.timeout_detik}
        if params is not None:
            kwargs["params"] = params
        if headers is not None:
            kwargs["headers"] = headers
        r = pengambil(url, **kwargs)
        r.raise_for_status()
        return r

    def _get_json(self, url, params=None, headers=None):
        return self._panggil_get(url, params=params, headers=headers).json()

    def _get_text(self, url, params=None, headers=None):
        return self._panggil_get(url, params=params, headers=headers).text