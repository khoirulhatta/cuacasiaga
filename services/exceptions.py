"""Hierarki exception domain WeatherGuard."""


class WeatherGuardError(Exception):
    """Induk seluruh error domain WeatherGuard."""


class KoordinatTidakValid(WeatherGuardError, ValueError):
    """Koordinat bukan angka atau di luar wilayah Indonesia."""


class GagalAmbilData(WeatherGuardError):
    """API eksternal cuaca/lokasi gagal dihubungi atau respons tidak valid."""


class FirmsBelumDikonfigurasi(WeatherGuardError):
    """FIRMS_MAP_KEY belum diatur pada environment variables."""


class GagalAmbilHotspot(WeatherGuardError):
    """NASA FIRMS gagal dihubungi atau respons CSV tidak valid."""


class DataTidakCukup(WeatherGuardError):
    """Data cuaca terlalu sedikit untuk menghitung skor kewaspadaan."""