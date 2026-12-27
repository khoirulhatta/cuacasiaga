"""Orkestrator layanan cuaca, kualitas udara, titik panas, dan kewaspadaan karhutla."""
from datetime import datetime, timezone

from services.exceptions import FirmsBelumDikonfigurasi, GagalAmbilHotspot
from services.nasa_firms import BATAS_NRT_HARI, normalisasi_mode, validasi_tanggal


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

    def ambil_paket_hotspot(self, mode="24-jam", tanggal=None):
        mode_norm = normalisasi_mode(mode)
        sekarang_utc = datetime.now(timezone.utc)
        hari_ini_utc = sekarang_utc.strftime("%Y-%m-%d")

        if mode_norm == "hari-ini":
            kunci = ("indonesia", "hari-ini", hari_ini_utc)
            ttl_khusus = None
            label_rentang = f"Hari ini ({hari_ini_utc} UTC)"
            tgl_hasil = hari_ini_utc
            sumber = "NASA FIRMS (VIIRS NOAA-20, NOAA-21 & MODIS)"
        elif mode_norm == "tanggal":
            tgl_obj = validasi_tanggal(tanggal, sekarang_utc)
            tgl_hasil = tgl_obj.strftime("%Y-%m-%d")
            umur_hari = (sekarang_utc.date() - tgl_obj).days
            kunci = ("indonesia", "tanggal", tgl_hasil)
            ttl_khusus = 24 * 60 * 60 if tgl_obj < sekarang_utc.date() else None
            label_rentang = f"Tanggal {tgl_hasil} (UTC)"
            sumber = (
                "NASA FIRMS (Arsip SP)"
                if umur_hari > BATAS_NRT_HARI
                else "NASA FIRMS (VIIRS NOAA-20, NOAA-21 & MODIS)"
            )
        else:
            kunci = ("indonesia", "24-jam")
            ttl_khusus = None
            label_rentang = "24 jam terakhir"
            tgl_hasil = None
            sumber = "NASA FIRMS (VIIRS NOAA-20, NOAA-21 & MODIS)"

        paket = self.cache_hotspot.ambil(kunci)
        if paket is not None:
            return paket, True

        if mode_norm == "24-jam" and not tgl_hasil:
            # Panggilan tanpa argumen menjaga kompatibilitas mock/test lama (mis. lambda: [])
            titik = self.firms_client.ambil_hotspot_indonesia()
        else:
            titik = self.firms_client.ambil_hotspot_indonesia(mode=mode_norm, tanggal=tgl_hasil)

        paket = {
            "titik": titik,
            "mode": mode_norm,
            "tanggal": tgl_hasil,
            "rentang": label_rentang,
            "sumber": sumber,
            "diperbarui": self._stempel_waktu(),
        }
        try:
            self.cache_hotspot.simpan(kunci, paket, ttl_detik=ttl_khusus)
        except TypeError:
            self.cache_hotspot.simpan(kunci, paket)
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