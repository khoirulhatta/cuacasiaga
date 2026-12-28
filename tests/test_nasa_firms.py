"""Unit test untuk integrasi NASA FIRMS dan endpoint /api/hotspots."""
from datetime import datetime, timedelta, timezone

import pytest
import requests

import app as app_module
from services import nasa_firms as firms


CONTOH_CSV_FIRMS = (
    "latitude,longitude,brightness,scan,track,acq_date,acq_time,satellite,instrument,confidence,version,bright_t31,frp,daynight\n"
    "-2.2500,113.9500,330.5,0.4,0.4,2026-10-25,0542,N20,VIIRS,h,2.0NRT,295.1,18.4,D\n"
    "-0.0300,109.3400,315.2,0.5,0.4,2026-10-25,0610,A,MODIS,85,6.1NRT,291.0,7.2,D\n"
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

    acuan = datetime(2026, 10, 25, 10, 0, tzinfo=timezone.utc)
    hasil = firms.ambil_hotspot_kalimantan(mode="24-jam", sekarang_utc=acuan)
    # Terdeduplikasi dari 3 sensor menjadi 2 titik, diurutkan terbaru dahulu
    assert len(hasil) == 2
    assert hasil[0]["waktu"] == "2026-10-25 06:10 UTC"
    assert hasil[0]["kepercayaan"] == "Tinggi"
    assert hasil[0]["satelit"] == "MODIS (Aqua)"
    assert hasil[1]["waktu"] == "2026-10-25 05:42 UTC"
    assert hasil[1]["kepercayaan"] == "Tinggi"
    assert hasil[1]["satelit"] == "VIIRS (NOAA-20)"
    assert hasil[1]["frp"] == 18.4


def test_filter_hari_ini_dan_24_jam(monkeypatch):
    monkeypatch.setenv("FIRMS_MAP_KEY", "kunci_dummy_32_karakter_12345678")
    csv_dua_hari = (
        "latitude,longitude,acq_date,acq_time,satellite,instrument,confidence,frp\n"
        "-2.2500,113.9500,2026-12-27,0200,N20,VIIRS,n,10.0\n"  # hari ini (3 jam lalu)
        "-1.1000,114.2000,2026-12-26,2000,N21,VIIRS,h,12.0\n"  # kemarin (9 jam lalu)
        "-0.5000,115.0000,2026-12-26,0100,N20,VIIRS,l,5.0\n"   # kemarin (28 jam lalu)
    )

    class ResponsPalsu:
        text = csv_dua_hari

        def raise_for_status(self):
            pass

    monkeypatch.setattr(firms.requests, "get", lambda *args, **kwargs: ResponsPalsu())
    acuan = datetime(2026, 12, 27, 5, 0, tzinfo=timezone.utc)

    hari_ini = firms.ambil_hotspot_indonesia(mode="hari-ini", sekarang_utc=acuan)
    assert len(hari_ini) == 1
    assert hari_ini[0]["waktu"] == "2026-12-27 02:00 UTC"

    dua_empat = firms.ambil_hotspot_indonesia(mode="24-jam", sekarang_utc=acuan)
    assert len(dua_empat) == 2


def test_filter_tanggal_validasi_dan_gagal_jaringan(monkeypatch):
    monkeypatch.setenv("FIRMS_MAP_KEY", "kunci_dummy_32_karakter_12345678")
    besok = (datetime.now(timezone.utc) + timedelta(days=1)).strftime("%Y-%m-%d")

    with pytest.raises(ValueError):
        firms.ambil_hotspot_indonesia(mode="tanggal", tanggal=besok)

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

    # 2. Saat FIRMS_MAP_KEY aktif dan memakai filter tanggal spesifik
    monkeypatch.setenv("FIRMS_MAP_KEY", "kunci_dummy_32_karakter_12345678")

    class ResponsPalsu:
        text = CONTOH_CSV_FIRMS

        def raise_for_status(self):
            pass

    monkeypatch.setattr(firms.requests, "get", lambda *args, **kwargs: ResponsPalsu())
    res_aktif = klien.get("/api/hotspots?mode=tanggal&tanggal=2026-10-25")
    data = res_aktif.get_json()
    assert res_aktif.status_code == 200
    assert data["aktif"] is True
    assert data["mode"] == "tanggal"
    assert data["tanggal"] == "2026-10-25"
    assert data["jumlah"] == 2

@pytest.mark.parametrize("kode,harapan", [
    (None, "Tidak diketahui"),
    ("", "Tidak diketahui"),
    ("abc", "abc"),
    ("20", "Rendah"),
    ("50", "Sedang"),
    ("85", "Tinggi"),
    ("l", "Rendah"),
    ("n", "Sedang"),
    ("h", "Tinggi"),
])
def test_label_kepercayaan_lengkap(kode, harapan):
    assert firms.label_kepercayaan(kode) == harapan


@pytest.mark.parametrize("tanggal_buruk", ["", "25-10-2026", "1999-12-31"])
def test_validasi_tanggal_tidak_valid(tanggal_buruk):
    with pytest.raises(ValueError):
        firms.validasi_tanggal(tanggal_buruk)


def test_normalisasi_mode_tidak_valid():
    with pytest.raises(ValueError):
        firms.normalisasi_mode("mingguan")


def test_fallback_nrt_dan_sp_berdasarkan_umur(monkeypatch):
    monkeypatch.setenv("FIRMS_MAP_KEY", "kunci_dummy_32_karakter_12345678")
    url_dipanggil = []

    class ResponsHeaderKosong:
        text = "latitude,longitude,acq_date,acq_time,satellite,instrument,confidence,frp\n"

        def raise_for_status(self):
            pass

    def fake_get(url, *args, **kwargs):
        url_dipanggil.append(url)
        return ResponsHeaderKosong()

    monkeypatch.setattr(firms.requests, "get", fake_get)
    acuan = datetime(2026, 12, 27, 5, 0, tzinfo=timezone.utc)

    # Umur 165 hari (> 150 dan <= 180) -> SP dulu, fallback ke NRT
    firms.ambil_hotspot_indonesia(mode="tanggal", tanggal="2026-07-15", sekarang_utc=acuan)
    assert any("_SP/" in u for u in url_dipanggil)
    assert any("_NRT/" in u for u in url_dipanggil)

    # Umur 98 hari (>= 90 dan <= 150) -> NRT dulu, fallback ke SP
    url_dipanggil.clear()
    firms.ambil_hotspot_indonesia(mode="tanggal", tanggal="2026-09-20", sekarang_utc=acuan)
    assert any("_NRT/" in u for u in url_dipanggil)
    assert any("_SP/" in u for u in url_dipanggil)