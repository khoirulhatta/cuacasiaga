import pytest
import requests

from services.air_quality import AirQualityClient
from services.exceptions import GagalAmbilData


@pytest.mark.parametrize("nilai,harapan", [
    (None, "Tidak diketahui"),
    (0, "Baik"),
    (50, "Baik"),
    (51, "Sedang"),
    (100, "Sedang"),
    (101, "Tidak sehat (sensitif)"),
    (150, "Tidak sehat (sensitif)"),
    (151, "Tidak sehat"),
    (200, "Tidak sehat"),
    (201, "Sangat tidak sehat"),
    (300, "Sangat tidak sehat"),
    (301, "Berbahaya"),
])
def test_label_us_aqi(nilai, harapan):
    assert AirQualityClient.label_us_aqi(nilai) == harapan


def test_ambil_kualitas_udara_sukses():
    class ResponsPalsu:
        def raise_for_status(self):
            pass

        def json(self):
            return {
                "timezone_abbreviation": "WIB",
                "current": {
                    "time": "2026-12-28T16:00",
                    "us_aqi": 72,
                    "pm2_5": 18.5,
                    "pm10": 24.0,
                },
            }

    klien = AirQualityClient(http_get=lambda *args, **kwargs: ResponsPalsu())
    hasil = klien.ambil_kualitas_udara(-2.21, 113.92)
    assert hasil["us_aqi"] == 72
    assert hasil["status_aqi"] == "Sedang"
    assert hasil["pm2_5"] == 18.5
    assert hasil["pm10"] == 24.0
    assert hasil["zona_waktu"] == "WIB"


def test_ambil_kualitas_udara_format_tidak_sesuai():
    class ResponsKosong:
        def raise_for_status(self):
            pass

        def json(self):
            return {"current": None}

    klien = AirQualityClient(http_get=lambda *args, **kwargs: ResponsKosong())
    with pytest.raises(GagalAmbilData):
        klien.ambil_kualitas_udara(-2.21, 113.92)


def test_ambil_kualitas_udara_gagal_jaringan_dan_json():
    def gagal_koneksi(*args, **kwargs):
        raise requests.ConnectionError("Timeout")

    klien_jaringan = AirQualityClient(http_get=gagal_koneksi)
    with pytest.raises(GagalAmbilData):
        klien_jaringan.ambil_kualitas_udara(-2.21, 113.92)

    class ResponsJsonRusak:
        def raise_for_status(self):
            pass

        def json(self):
            raise ValueError("JSON tidak valid")

    klien_json = AirQualityClient(http_get=lambda *args, **kwargs: ResponsJsonRusak())
    with pytest.raises(GagalAmbilData):
        klien_json.ambil_kualitas_udara(-2.21, 113.92)