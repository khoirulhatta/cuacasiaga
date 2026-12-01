"""Unit test untuk integrasi NASA FIRMS dan endpoint /api/hotspots."""
import pytest
import requests

import app as app_module
from services import nasa_firms as firms


CONTOH_CSV_FIRMS = (
    "latitude,longitude,brightness,scan,track,acq_date,acq_time,satellite,instrument,confidence,version,bright_t31,frp,daynight\n"
    "-2.2500,113.9500,330.5,0.4,0.4,2026-10-25,0542,N,VIIRS,h,2.0NRT,295.1,18.4,D\n"
    "-0.0300,109.3400,315.2,0.5,0.4,2026-10-25,0610,N,VIIRS,n,2.0NRT,291.0,7.2,D\n"
)


@pytest.fixture(autouse=True)
def bersihkan_cache_hotspot():
    """Pastikan cache hotspot kosong sebelum dan sesudah tiap pengujian."""
    app_module.cache_hotspot.kosongkan()
    yield
    app_module.cache_hotspot.kosongkan()


def test_jarak_km_dan_hitung_radius():
    titik = [
        {"lat": -2.25, "lon": 113.95},   # ~5,5 km dari Palangka Raya (masuk radius 50 km)
        {"lat": -0.03, "lon": 109.34},   # ~563 km dari Palangka Raya (di luar radius)
    ]
    jumlah = firms.hitung_dalam_radius(titik, -2.21, 113.92, radius_km=50.0)
    assert jumlah == 1


def test_ambil_hotspot_tanpa_api_key(monkeypatch):
    monkeypatch.delenv("FIRMS_MAP_KEY", raising=False)
    with pytest.raises(firms.FirmsBelumDikonfigurasi):
        firms.ambil_hotspot_kalimantan()


def test_ambil_hotspot_sukses_dengan_mock_csv(monkeypatch):
    monkeypatch.setenv("FIRMS_MAP_KEY", "kunci_dummy_32_karakter_12345678")

    class ResponsPalsu:
        text = CONTOH_CSV_FIRMS

        def raise_for_status(self):
            pass

    monkeypatch.setattr(firms.requests, "get", lambda *args, **kwargs: ResponsPalsu())

    hasil = firms.ambil_hotspot_kalimantan()
    assert len(hasil) == 2
    assert hasil[0]["kepercayaan"] == "Tinggi"
    assert hasil[0]["waktu"] == "2026-10-25 05:42 UTC"
    assert hasil[0]["frp"] == 18.4
    assert hasil[1]["kepercayaan"] == "Sedang"


def test_ambil_hotspot_gagal_jaringan(monkeypatch):
    monkeypatch.setenv("FIRMS_MAP_KEY", "kunci_dummy_32_karakter_12345678")

    def gagal(*args, **kwargs):
        raise requests.ConnectionError("Koneksi terputus")

    monkeypatch.setattr(firms.requests, "get", gagal)

    with pytest.raises(firms.GagalAmbilHotspot):
        firms.ambil_hotspot_kalimantan()


def test_endpoint_hotspots_nonaktif_dan_aktif(monkeypatch):
    klien = app_module.app.test_client()

    # 1. Saat FIRMS_MAP_KEY belum dipasang -> HTTP 200 dengan aktif=False
    monkeypatch.delenv("FIRMS_MAP_KEY", raising=False)
    res_nonaktif = klien.get("/api/hotspots")
    assert res_nonaktif.status_code == 200
    assert res_nonaktif.get_json()["aktif"] is False

    # 2. Saat FIRMS_MAP_KEY aktif dan API merespons CSV valid -> HTTP 200 dengan 2 titik
    monkeypatch.setenv("FIRMS_MAP_KEY", "kunci_dummy_32_karakter_12345678")

    class ResponsPalsu:
        text = CONTOH_CSV_FIRMS

        def raise_for_status(self):
            pass

    monkeypatch.setattr(firms.requests, "get", lambda *args, **kwargs: ResponsPalsu())
    res_aktif = klien.get("/api/hotspots")
    data = res_aktif.get_json()
    assert res_aktif.status_code == 200
    assert data["aktif"] is True
    assert data["jumlah"] == 2