"""Layanan daftar provinsi, pencarian lokasi, dan reverse geocoding."""
import json

import requests

from services.base import BaseHttpClient, GeoBounds
from services.exceptions import GagalAmbilData

URL_GEOCODING = "https://geocoding-api.open-meteo.com/v1/search"
URL_NOMINATIM = "https://nominatim.openstreetmap.org/reverse"


class LocationService(BaseHttpClient):
    """Mengelola daftar provinsi Indonesia, pencarian kota, dan terjemahan koordinat."""

    def __init__(
        self,
        path_lokasi,
        cache_pencarian,
        cache_reverse,
        geo=None,
        timeout_detik=10,
        http_get=None,
    ):
        super().__init__(timeout_detik=timeout_detik, http_get=http_get)
        self.path_lokasi = path_lokasi
        self.cache_pencarian = cache_pencarian
        self.cache_reverse = cache_reverse
        self.geo = geo or GeoBounds()

    def muat_daftar_provinsi(self):
        """Membaca daftar 38 provinsi beserta titik koordinat ibu kotanya."""
        with open(self.path_lokasi, encoding="utf-8") as f:
            return json.load(f)

    def cari_lokasi(self, kueri):
        """Mencari kota, kabupaten, atau kecamatan di seluruh Indonesia."""
        teks = (kueri or "").strip()
        if len(teks) < 2:
            return []

        kunci_cache = teks.lower()
        tersimpan = self.cache_pencarian.ambil(kunci_cache)
        if tersimpan is not None:
            return tersimpan

        try:
            data = self._get_json(
                URL_GEOCODING,
                params={
                    "name": teks,
                    "count": 8,
                    "language": "id",
                    "format": "json",
                    "countryCode": "ID",
                },
            )
        except (requests.RequestException, ValueError) as e:
            raise GagalAmbilData("Layanan pencarian lokasi sementara tidak tersedia.") from e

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

        self.cache_pencarian.simpan(kunci_cache, hasil)
        return hasil

    def reverse_geocode(self, lat, lon):
        """Menerjemahkan koordinat menjadi nama kecamatan, kota/kabupaten, dan provinsi."""
        kunci_cache = (round(lat, 3), round(lon, 3))
        tersimpan = self.cache_reverse.ambil(kunci_cache)
        if tersimpan is not None:
            return tersimpan

        try:
            data = self._get_json(
                URL_NOMINATIM,
                params={
                    "format": "jsonv2",
                    "lat": lat,
                    "lon": lon,
                    "zoom": 14,
                    "accept-language": "id",
                },
                headers={"User-Agent": "WeatherGuard-RPL/1.0"},
            )
        except (requests.RequestException, ValueError):
            return {"alamat": "Wilayah tidak teridentifikasi (gagal memuat alamat)"}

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
        self.cache_reverse.simpan(kunci_cache, hasil)
        return hasil