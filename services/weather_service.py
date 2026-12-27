"""Orkestrator layanan cuaca, kualitas udara, hotspot, dan kewaspadaan karhutla."""
from datetime import datetime, timezone

from services.exceptions import FirmsBelumDikonfigurasi, GagalAmbilHotspot


class WeatherService:
    """Menggabungkan klien API eksternal, kalkulator risiko, dan cache."""

    def __init__(
        self,
        cuaca_client,
        aqi_client,
        firms_client,
        risiko_calc,
        cache_cuaca,
        cache_hotspot,
        cache_aqi,
    ):
        self.cuaca_client = cuaca_client
        self.aqi_client = aqi_client
        self.firms_client = firms_client
        self.risiko_calc = risiko_calc
        self.cache_cuaca = cache_cuaca
        self.cache_hotspot = cache_hotspot
        self.cache_aqi = cache_aqi

    @staticmethod
    def _stempel_waktu():
        return datetime.now(timezone.utc).isoformat(timespec="seconds")

    def ambil_cuaca_dan_meta(self, lat, lon):
        kunci = (lat, lon)
        paket = self.cache_cuaca.ambil(kunci)
        if paket is not None:
            return paket, True
        mentah = self.cuaca_client.ambil_cuaca_mentah(lat, lon)
        paket = {"data": mentah, "diperbarui": self._stempel_waktu()}
        self.cache_cuaca.simpan(kunci, paket)
        return paket, False

    def ambil_kualitas_udara_dan_meta(self, lat, lon):
        kunci = (lat, lon)
        paket = self.cache_aqi.ambil(kunci)
        if paket is not None:
            return paket, True
        data_aqi = self.aqi_client.ambil_kualitas_udara(lat, lon)
        paket = {"data": data_aqi, "diperbarui": self._stempel_waktu()}
        self.cache_aqi.simpan(kunci, paket)
        return paket, False

    def ambil_paket_hotspot(self):
        paket = self.cache_hotspot.ambil("indonesia")
        if paket is not None:
            return paket, True
        titik = self.firms_client.ambil_hotspot_indonesia()
        paket = {"titik": titik, "diperbarui": self._stempel_waktu()}
        self.cache_hotspot.simpan("indonesia", paket)
        return paket, False

    def hitung_risiko_lokasi(self, lat, lon):
        paket, dari_cache = self.ambil_cuaca_dan_meta(lat, lon)

        jumlah_hotspot = None
        try:
            paket_hs, _ = self.ambil_paket_hotspot()
            jumlah_hotspot = self.firms_client.hitung_dalam_radius(
                paket_hs["titik"], lat, lon, radius_km=50.0
            )
        except (FirmsBelumDikonfigurasi, GagalAmbilHotspot):
            jumlah_hotspot = None

        hasil = self.risiko_calc.hitung_kewaspadaan(
            paket["data"], jumlah_hotspot=jumlah_hotspot
        )
        hasil.update({
            "lokasi": {"lat": lat, "lon": lon},
            "diperbarui": paket["diperbarui"],
            "dari_cache": dari_cache,
            "sumber": "Open-Meteo.com & NASA FIRMS" if jumlah_hotspot is not None else "Open-Meteo.com",
        })
        return hasil