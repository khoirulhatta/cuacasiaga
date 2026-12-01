import pytest

import app as modul_app
from services import open_meteo as om


@pytest.fixture
def klien(monkeypatch):
    monkeypatch.delenv("FIRMS_MAP_KEY", raising=False)   # isolasi tes dari .env lokal
    modul_app.cache_cuaca.kosongkan()                   # setiap tes mulai dengan cache kosong
    modul_app.cache_hotspot.kosongkan()
    modul_app.cache_pencarian.kosongkan()
    modul_app.app.config["TESTING"] = True
    return modul_app.app.test_client()


@pytest.fixture
def api_palsu(monkeypatch, data_contoh):
    """Mengganti pemanggilan Open-Meteo dengan data tiruan dan menghitung berapa kali dipanggil."""
    panggilan = []

    def palsu(lat, lon):
        panggilan.append((lat, lon))
        return data_contoh

    monkeypatch.setattr(om, "ambil_cuaca_mentah", palsu)
    return panggilan


def test_health(klien):
    assert klien.get("/api/health").get_json() == {"status": "ok"}


def test_lokasi(klien):
    data = klien.get("/api/lokasi").get_json()
    assert len(data) >= 5
    for k in data:
        assert {"nama", "provinsi", "lat", "lon"} <= set(k)


def test_cari_lokasi_pendek_kosong(klien):
    r = klien.get("/api/cari-lokasi?q=a")
    assert r.status_code == 200
    assert r.get_json() == []


def test_cari_lokasi_indonesia_berhasil(klien, monkeypatch):
    class ResponsPalsu:
        def raise_for_status(self):
            pass

        def json(self):
            return {
                "results": [
                    {
                        "name": "Pekanbaru",
                        "admin1": "Riau",
                        "admin2": "Kota Pekanbaru",
                        "latitude": 0.5071,
                        "longitude": 101.4478,
                    }
                ]
            }

    monkeypatch.setattr(modul_app.requests, "get", lambda *a, **kw: ResponsPalsu())

    r = klien.get("/api/cari-lokasi?q=Pekanbaru")
    assert r.status_code == 200
    data = r.get_json()
    assert len(data) == 1
    assert data[0]["nama"] == "Pekanbaru"
    assert data[0]["provinsi"] == "Riau"
    assert data[0]["label"] == "Pekanbaru, Kota Pekanbaru, Riau"


def test_weather_berhasil(klien, api_palsu):
    r = klien.get("/api/weather?lat=-2.21&lon=113.92")
    assert r.status_code == 200
    j = r.get_json()
    assert j["suhu"] == 33.1 and j["kondisi"] == "Cerah berawan"
    assert j["sumber"] == "Open-Meteo.com"
    assert j["dari_cache"] is False
    assert "diperbarui" in j


def test_panggilan_kedua_memakai_cache(klien, api_palsu):
    klien.get("/api/weather?lat=-2.21&lon=113.92")
    j = klien.get("/api/forecast?lat=-2.21&lon=113.92").get_json()
    assert j["dari_cache"] is True
    assert len(api_palsu) == 1      # Open-Meteo hanya dipanggil sekali untuk lokasi yang sama


def test_forecast_berhasil(klien, api_palsu):
    j = klien.get("/api/forecast?lat=-0.03&lon=109.34").get_json()
    assert len(j["per_jam"]) == 48 and len(j["per_hari"]) == 7


@pytest.mark.parametrize("url", ["/api/weather", "/api/weather?lat=abc&lon=1", "/api/forecast?lat=50&lon=113"])
def test_masukan_tidak_valid(klien, api_palsu, url):
    r = klien.get(url)
    assert r.status_code == 400 and "error" in r.get_json()
    assert api_palsu == []          # API tidak dipanggil bila masukan salah


def test_open_meteo_gagal(klien, monkeypatch):
    def gagal(lat, lon):
        raise om.GagalAmbilData("simulasi gangguan")

    monkeypatch.setattr(om, "ambil_cuaca_mentah", gagal)
    r = klien.get("/api/weather?lat=-2.21&lon=113.92")
    assert r.status_code == 502 and "error" in r.get_json()


def test_fire_risk_berhasil(klien, api_palsu):
    r = klien.get("/api/fire-risk?lat=-2.21&lon=113.92")
    assert r.status_code == 200
    j = r.get_json()
    assert j["kategori"] == "Tinggi" and j["persen"] == 53
    assert j["lokasi"] == {"lat": -2.21, "lon": 113.92}
    assert j["sumber"] == "Open-Meteo.com"
    assert len(j["faktor"]) == 5


def test_fire_risk_memakai_cache_bersama(klien, api_palsu):
    klien.get("/api/weather?lat=-2.21&lon=113.92")
    klien.get("/api/fire-risk?lat=-2.21&lon=113.92")
    assert len(api_palsu) == 1


def test_fire_risk_masukan_tidak_valid(klien, api_palsu):
    assert klien.get("/api/fire-risk?lat=abc&lon=113").status_code == 400


def test_fire_risk_data_tidak_cukup(klien, monkeypatch, data_contoh):
    data_contoh["daily"]["time"] = ["2020-01-01"] * 14
    monkeypatch.setattr(om, "ambil_cuaca_mentah", lambda lat, lon: data_contoh)
    r = klien.get("/api/fire-risk?lat=-2.21&lon=113.92")
    assert r.status_code == 502 and "error" in r.get_json()


def test_hotspots_wilayah_indonesia(klien, monkeypatch):
    monkeypatch.setenv("FIRMS_MAP_KEY", "kunci_dummy_testing")
    monkeypatch.setattr(modul_app.firms, "ambil_hotspot_indonesia", lambda: [])

    r = klien.get("/api/hotspots")
    assert r.status_code == 200
    j = r.get_json()
    assert j["aktif"] is True
    assert j["wilayah"] == "Indonesia"
    assert j["jumlah"] == 0