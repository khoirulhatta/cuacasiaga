// core.js - Utilitas geografis & klien HTTP API bersama (OOP ES6)
(function (global) {
    class GeoUtils {
        static LAT_MIN = -11.5;
        static LAT_MAKS = 6.5;
        static LON_MIN = 94.0;
        static LON_MAKS = 141.5;

        static dalamBatasIndonesia(lat, lon) {
            return Number.isFinite(lat) && Number.isFinite(lon)
                && lat >= GeoUtils.LAT_MIN && lat <= GeoUtils.LAT_MAKS
                && lon >= GeoUtils.LON_MIN && lon <= GeoUtils.LON_MAKS;
        }

        static formatAngka(n, satuan = '') {
            return (n === null || n === undefined || Number.isNaN(Number(n)))
                ? '-'
                : Math.round(Number(n)) + satuan;
        }

        static buatEl(tag, kelas, teks) {
            const node = document.createElement(tag);
            if (kelas) node.className = kelas;
            if (teks !== undefined) node.textContent = teks;
            return node;
        }

        static formatWaktu(iso) {
            return new Date(iso).toLocaleString('id-ID', {
                dateStyle: 'medium',
                timeStyle: 'short',
            });
        }

        static formatJamTitik(isoAtauJam, fallback = '-') {
            const cocok = String(isoAtauJam || '').match(/(\d{1,2})[:.](\d{2})/);
            if (!cocok) return fallback;
            return `${cocok[1].padStart(2, '0')}.${cocok[2]}`;
        }
    }

    class WeatherApiClient {
        constructor(baseUrl = '') {
            this.baseUrl = baseUrl;
        }

        async ambilJSON(path) {
            const respons = await fetch(this.baseUrl + path);
            let isi = {};
            try { isi = await respons.json(); } catch { /* respons bukan JSON */ }
            if (!respons.ok) throw new Error(isi.error || 'Terjadi kesalahan saat memuat data.');
            return isi;
        }

        getLokasiProvinsi() {
            return this.ambilJSON('/api/lokasi');
        }

        cariLokasi(kueri) {
            return this.ambilJSON('/api/cari-lokasi?q=' + encodeURIComponent(kueri));
        }

        getWeather(lat, lon) {
            return this.ambilJSON(`/api/weather?lat=${lat}&lon=${lon}`);
        }

        getForecast(lat, lon) {
            return this.ambilJSON(`/api/forecast?lat=${lat}&lon=${lon}`);
        }

        getFireRisk(lat, lon) {
            return this.ambilJSON(`/api/fire-risk?lat=${lat}&lon=${lon}`);
        }

        getAirQuality(lat, lon) {
            return this.ambilJSON(`/api/air-quality?lat=${lat}&lon=${lon}`);
        }

        getHotspots(mode = '24-jam', tanggal = '') {
            const params = new URLSearchParams({ mode });
            if (mode === 'tanggal' && tanggal) {
                params.set('tanggal', tanggal);
            }
            return this.ambilJSON('/api/hotspots?' + params.toString());
        }

        reverseGeocode(lat, lon) {
            return this.ambilJSON(`/api/reverse-geocode?lat=${lat}&lon=${lon}`);
        }
    }

    global.WG = { GeoUtils, WeatherApiClient };
})(window);