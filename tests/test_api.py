import pytest

import app as modul_app
from services.exceptions import GagalAmbilData


@pytest.fixture
def klien(monkeypatch):
    monkeypatch.delenv("FIRMS_MAP_KEY", raising=False)
    modul_app.cache_cuaca.kosongkan()
    modul_app.cache_aqi.kosongkan()
    modul_app.cache_hotspot.kosongkan()
    modul_app.cache_pencarian.kosongkan()
    modul_app.cache_reverse_geocode.kosongkan()
    modul_app.app.config["TESTING"] = True
    return modul_app.app.test_client()


@pytest.fixture
def api_palsu(monkeypatch, data_contoh):
    panggilan = []

    def palsu(lat, lon):
        panggilan.append((lat, lon))
        return data_contoh

    monkeypatch.setattr(modul_app.weather_service.cuaca_client, "ambil_cuaca_mentah", palsu)
    return panggilan


def test_health(klien):
    assert klien.get("/api/health").get_json() == {"status": "ok"}


def test_lokasi(klien):
    data = klien.get("/api/lokasi").get_json()
    assert len(data) == 38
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
    assert data[0]["label"] == "Pekanbaru, Kota Pekanbaru, Riau"


def test_weather_berhasil(klien, api_palsu):
    r = klien.get("/api/weather?lat=-2.21&lon=113.92")
    assert r.status_code == 200
    j = r.get_json()
    assert j["suhu"] == 33.1 and j["kondisi"] == "Cerah berawan"
    assert j["terbit"].endswith("05:30") and j["terbenam"].endswith("17:58")
    assert j["indeks_uv"] == 4.2 and j["tekanan"] == 1012.0
    assert j["sumber"] == "Open-Meteo.com"
    assert j["dari_cache"] is False


def test_panggilan_kedua_memakai_cache(klien, api_palsu):
    klien.get("/api/weather?lat=-2.21&lon=113.92")
    j = klien.get("/api/forecast?lat=-2.21&lon=113.92").get_json()
    assert j["dari_cache"] is True
    assert len(api_palsu) == 1


def test_forecast_berhasil(klien, api_palsu):
    j = klien.get("/api/forecast?lat=-0.03&lon=109.34").get_json()
    assert len(j["per_jam"]) == 48 and len(j["per_hari"]) == 7
    assert "kode_cuaca" in j["per_jam"][0] and "kondisi" in j["per_jam"][0]


def test_air_quality_berhasil(klien, monkeypatch):
    monkeypatch.setattr(
        modul_app.weather_service.aqi_client,
        "ambil_kualitas_udara",
        lambda lat, lon: {
            "waktu": "2026-10-25T14:00",
            "zona_waktu": "WIB",
            "us_aqi": 72,
            "status_aqi": "Sedang",
            "pm2_5": 11.4,
            "pm10": 18.2,
        },
    )
    r = klien.get("/api/air-quality?lat=-2.21&lon=113.92")
    assert r.status_code == 200
    j = r.get_json()
    assert j["us_aqi"] == 72 and j["status_aqi"] == "Sedang"


def test_reverse_geocode_berhasil(klien, monkeypatch):
    class ResponsPalsu:
        def raise_for_status(self):
            pass

        def json(self):
            return {
                "address": {
                    "suburb": "Jekan Raya",
                    "city": "Palangka Raya",
                    "state": "Kalimantan Tengah",
                }
            }

    monkeypatch.setattr(modul_app.requests, "get", lambda *a, **kw: ResponsPalsu())
    r = klien.get("/api/reverse-geocode?lat=-2.21&lon=113.92")
    assert r.status_code == 200
    assert r.get_json()["alamat"] == "Jekan Raya, Palangka Raya, Kalimantan Tengah"


@pytest.mark.parametrize("url", ["/api/weather", "/api/weather?lat=abc&lon=1", "/api/forecast?lat=50&lon=113"])
def test_masukan_tidak_valid(klien, api_palsu, url):
    r = klien.get(url)
    assert r.status_code == 400 and "error" in r.get_json()
    assert api_palsu == []


def test_open_meteo_gagal(klien, monkeypatch):
    def gagal(lat, lon):
        raise GagalAmbilData("simulasi gangguan")

    monkeypatch.setattr(modul_app.weather_service.cuaca_client, "ambil_cuaca_mentah", gagal)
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
    monkeypatch.setattr(modul_app.weather_service.cuaca_client, "ambil_cuaca_mentah", lambda lat, lon: data_contoh)
    r = klien.get("/api/fire-risk?lat=-2.21&lon=113.92")
    assert r.status_code == 502 and "error" in r.get_json()


def test_hotspots_wilayah_indonesia(klien, monkeypatch):
    monkeypatch.setenv("FIRMS_MAP_KEY", "kunci_dummy_testing")
    monkeypatch.setattr(modul_app.weather_service.firms_client, "ambil_hotspot_indonesia", lambda: [])
    r = klien.get("/api/hotspots")
    assert r.status_code == 200
    j = r.get_json()
    assert j["aktif"] is True and j["wilayah"] == "Indonesia" and j["jumlah"] == 0