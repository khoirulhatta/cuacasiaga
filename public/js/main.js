// main.js - Dasbor cuaca, prakiraan 48 jam, siklus surya, parameter lengkap & risiko karhutla (OOP ES6)
(function () {
    const { GeoUtils, WeatherApiClient } = window.WG;
    const byId = (id) => document.getElementById(id);

    const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const LOKASI_BAWAAN = {
        id: 'kalimantan-tengah',
        nama: 'Palangka Raya',
        provinsi: 'Kalimantan Tengah',
        lat: -2.21,
        lon: 113.92,
    };
    const ARAH_KOMPAS = [
        { kode: 'N', nama: 'Utara' },
        { kode: 'NNE', nama: 'Utara Timur Laut' },
        { kode: 'NE', nama: 'Timur Laut' },
        { kode: 'ENE', nama: 'Timur Timur Laut' },
        { kode: 'E', nama: 'Timur' },
        { kode: 'ESE', nama: 'Timur Tenggara' },
        { kode: 'SE', nama: 'Tenggara' },
        { kode: 'SSE', nama: 'Selatan Tenggara' },
        { kode: 'S', nama: 'Selatan' },
        { kode: 'SSW', nama: 'Selatan Barat Daya' },
        { kode: 'SW', nama: 'Barat Daya' },
        { kode: 'WSW', nama: 'Barat Barat Daya' },
        { kode: 'W', nama: 'Barat' },
        { kode: 'WNW', nama: 'Barat Barat Laut' },
        { kode: 'NW', nama: 'Barat Laut' },
        { kode: 'NNW', nama: 'Utara Barat Laut' },
    ];

    class HourlyChartRenderer {
        constructor(trackEl, stageEl, ringkasanEl) {
            this.trackEl = trackEl;
            this.stageEl = stageEl;
            this.ringkasanEl = ringkasanEl;
            this.colWidth = 84;
        }

        geser(deltaPx) {
            if (this.trackEl) this.trackEl.scrollBy({ left: deltaPx, behavior: 'smooth' });
        }

        ikonCuacaKecilSvg(kode, peluang, jamAngka, kondisiTeks) {
            const k = (kondisiTeks || '').toLowerCase();
            const isMalam = jamAngka >= 19 || jamAngka < 5;
            const kodeHujan = kode !== null && kode !== undefined && kode >= 51;
            const kodeBerawan = kode === 2 || kode === 3 || kode === 45 || kode === 48;
            const kodeCerahBerawan = kode === 1;

            if (kodeHujan || /hujan|gerimis|badai|petir/.test(k) || (kode == null && peluang >= 60)) {
                return '<svg class="w-9 h-9 wg-cloud-svg" viewBox="0 0 40 40" fill="none">' +
                    '<path class="wg-cloud-shape" d="M11 24h18a5.5 5.5 0 00.8-10.9A7.5 7.5 0 0015 11.8a6 6 0 00-4 12.2z"/>' +
                    '<path class="wg-rain-stroke" d="M15 28l-1.5 4M21 28l-1.5 4M27 28l-1.5 4" stroke-width="2" stroke-linecap="round"/></svg>';
            }
            if (kodeBerawan || (/berawan|mendung|kabut/.test(k) && !/cerah berawan/.test(k)) || (kode == null && peluang >= 30)) {
                return '<svg class="w-9 h-9 wg-cloud-svg" viewBox="0 0 40 40" fill="none">' +
                    '<path class="wg-cloud-shape" d="M10 27h20a6 6 0 00.9-11.9A8 8 0 0015 14a6.5 6.5 0 00-5 13z"/></svg>';
            }
            if (isMalam) {
                return '<svg class="w-9 h-9" viewBox="0 0 40 40" fill="none">' +
                    '<path d="M23 9a11 11 0 107.5 19A9 9 0 0123 9z" fill="#fde68a"/></svg>';
            }
            if (kodeCerahBerawan || /cerah berawan/.test(k) || (kode == null && peluang >= 10)) {
                return '<svg class="w-9 h-9 wg-cloud-svg" viewBox="0 0 40 40" fill="none">' +
                    '<circle cx="19" cy="17" r="7" fill="#fbbf24"/>' +
                    '<path class="wg-cloud-shape" d="M16 28h13a4.5 4.5 0 00.6-8.9 6 6 0 00-11.2-1.2 4.6 4.6 0 00-2.4 10.1z"/></svg>';
            }
            return '<svg class="w-9 h-9" viewBox="0 0 40 40" fill="none">' +
                '<circle cx="20" cy="20" r="8" fill="#fbbf24"/></svg>';
        }

        ikonPayungSvg() {
            return '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
                '<path d="M12 3a9 9 0 00-9 9h8v6a1.5 1.5 0 01-3 0 .75.75 0 00-1.5 0 3 3 0 006 0v-6h8a9 9 0 00-9-9z"/></svg>';
        }

        render(perJam, kondisiUtama = 'Cuaca terkini') {
            if (!this.stageEl || !Array.isArray(perJam) || perJam.length === 0) return;

            const rows = perJam.map((j, idx) => {
                const jamStr = String(j.waktu || '').slice(11, 16);
                const jamAngka = Number(jamStr.slice(0, 2));
                return {
                    waktuLabel: idx === 0 ? 'Sekarang' : jamStr.replace(':', '.'),
                    suhu: Number(j.suhu),
                    peluang: j.peluang_hujan == null ? 0 : Math.round(Number(j.peluang_hujan)),
                    jamAngka: Number.isNaN(jamAngka) ? new Date().getHours() : jamAngka,
                    kode: j.kode_cuaca ?? null,
                    kondisi: j.kondisi || '',
                };
            });

            const validTemps = rows.map((r) => r.suhu).filter((n) => Number.isFinite(n));
            const minT = validTemps.length ? Math.min(...validTemps) : 20;
            const maxT = validTemps.length ? Math.max(...validTemps) : 35;
            const spanT = Math.max(1, maxT - minT);

            if (this.ringkasanEl && validTemps.length) {
                this.ringkasanEl.textContent = `${kondisiUtama}. Tinggi ${Math.round(maxT)}\u00b0C & rendah ${Math.round(minT)}\u00b0C`;
            }

            const W = rows.length * this.colWidth;
            const SVG_H = 74;
            const PAD_TOP = 16;
            const PLOT_H = 26;

            const rowDiv = GeoUtils.buatEl('div', 'flex');
            rowDiv.style.width = W + 'px';

            rows.forEach((r) => {
                const item = GeoUtils.buatEl('div', 'jam-item');
                const waktuEl = GeoUtils.buatEl('span', 'jam-waktu', r.waktuLabel);
                const ikonWrap = GeoUtils.buatEl('div', 'h-9 flex items-center justify-center');
                ikonWrap.innerHTML = this.ikonCuacaKecilSvg(r.kode, r.peluang, r.jamAngka, r.kondisi);
                const hujanWrap = GeoUtils.buatEl('span', 'jam-hujan');
                hujanWrap.innerHTML = this.ikonPayungSvg();
                hujanWrap.append(GeoUtils.buatEl('span', '', r.peluang + '%'));
                item.append(waktuEl, ikonWrap, hujanWrap);
                rowDiv.append(item);
            });

            const pts = rows.map((r, i) => {
                if (!Number.isFinite(r.suhu)) return null;
                return {
                    x: i * this.colWidth + this.colWidth / 2,
                    y: PAD_TOP + (1 - (r.suhu - minT) / spanT) * PLOT_H,
                    label: Math.round(r.suhu) + '\u00b0',
                };
            }).filter(Boolean);

            let dPath = '';
            pts.forEach((p, i) => {
                if (i === 0) {
                    dPath += `M${p.x},${p.y}`;
                } else {
                    const prev = pts[i - 1];
                    const cx = (prev.x + p.x) / 2;
                    dPath += ` C${cx},${prev.y} ${cx},${p.y} ${p.x},${p.y}`;
                }
            });

            const ns = 'http://www.w3.org/2000/svg';
            const svg = document.createElementNS(ns, 'svg');
            svg.setAttribute('viewBox', `0 0 ${W} ${SVG_H}`);
            svg.setAttribute('width', String(W));
            svg.setAttribute('height', String(SVG_H));
            svg.setAttribute('class', 'block mt-2');
            svg.setAttribute('aria-hidden', 'true');

            if (pts.length > 1) {
                const path = document.createElementNS(ns, 'path');
                path.setAttribute('d', dPath);
                path.setAttribute('fill', 'none');
                path.setAttribute('stroke', 'var(--wg-curve)');
                path.setAttribute('stroke-width', '3');
                path.setAttribute('stroke-linecap', 'round');
                svg.append(path);
            }

            pts.forEach((p) => {
                const dot = document.createElementNS(ns, 'circle');
                dot.setAttribute('cx', String(p.x));
                dot.setAttribute('cy', String(p.y));
                dot.setAttribute('r', '4.5');
                dot.setAttribute('fill', 'var(--wg-curve-dot-fill)');
                dot.setAttribute('stroke', 'var(--wg-curve-dot-stroke)');
                dot.setAttribute('stroke-width', '2');
                svg.append(dot);

                const txt = document.createElementNS(ns, 'text');
                txt.setAttribute('x', String(p.x));
                txt.setAttribute('y', String(p.y + 20));
                txt.setAttribute('text-anchor', 'middle');
                txt.setAttribute('font-size', '13');
                txt.setAttribute('font-weight', '700');
                txt.setAttribute('fill', 'var(--wg-text)');
                txt.textContent = p.label;
                svg.append(txt);
            });

            this.stageEl.style.width = W + 'px';
            this.stageEl.replaceChildren(rowDiv, svg);
        }
    }

    class SolarWaveRenderer {
        constructor(svgEl, terbitEl, terbenamEl) {
            this.svgEl = svgEl;
            this.terbitEl = terbitEl;
            this.terbenamEl = terbenamEl;
        }

        parseMenitJam(teks, fallback) {
            const m = String(teks || '').match(/(\d{1,2})[:.](\d{2})/);
            return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : fallback;
        }

        render(terbit, terbenam, jamLokal) {
            if (this.terbitEl && terbit) {
                this.terbitEl.textContent = GeoUtils.formatJamTitik(terbit, this.terbitEl.textContent);
            }
            if (this.terbenamEl && terbenam) {
                this.terbenamEl.textContent = GeoUtils.formatJamTitik(terbenam, this.terbenamEl.textContent);
            }
            if (!this.svgEl) return;

            const riseMin = this.parseMenitJam(this.terbitEl ? this.terbitEl.textContent : terbit, 5 * 60 + 30);
            const setMin = this.parseMenitJam(this.terbenamEl ? this.terbenamEl.textContent : terbenam, 17 * 60 + 58);

            const now = new Date();
            const fallbackNow = now.getHours() * 60 + now.getMinutes();
            const nowMin = this.parseMenitJam(jamLokal, fallbackNow);

            const W = 240;
            const H = 120;
            const HORIZON = 64;
            const X_RISE = 56;
            const X_SET = 184;
            const SPAN = X_SET - X_RISE;
            const AMP = 40;

            let dWave = '';
            for (let x = 0; x <= W; x += 4) {
                const y = HORIZON - AMP * Math.sin(((x - X_RISE) / SPAN) * Math.PI);
                dWave += (x === 0 ? 'M' : 'L') + x + ',' + y.toFixed(1) + ' ';
            }

            const durasiSiang = Math.max(1, setMin - riseMin);
            const rawProgress = (nowMin - riseMin) / durasiSiang;
            const clampedProgress = Math.max(-0.38, Math.min(1.38, rawProgress));
            const xSun = X_RISE + clampedProgress * SPAN;
            const ySun = HORIZON - AMP * Math.sin(clampedProgress * Math.PI);
            const isSiang = rawProgress >= 0 && rawProgress <= 1;

            this.svgEl.innerHTML =
                `<defs>
                    <clipPath id="solar-clip-past-above"><rect x="0" y="0" width="${xSun.toFixed(1)}" height="${HORIZON}"/></clipPath>
                    <clipPath id="solar-clip-past-below"><rect x="0" y="${HORIZON}" width="${xSun.toFixed(1)}" height="${H - HORIZON}"/></clipPath>
                </defs>
                <rect x="0" y="${HORIZON}" width="${W}" height="${H - HORIZON}" fill="var(--wg-solar-below)"/>
                <line x1="0" y1="${HORIZON}" x2="${W}" y2="${HORIZON}" stroke="var(--wg-solar-horizon)" stroke-width="1"/>
                <path d="${dWave}" fill="none" stroke="var(--wg-solar-track)" stroke-width="3" stroke-linecap="round"/>
                <path d="${dWave}" fill="none" stroke="var(--wg-solar-gold)" stroke-opacity="0.38" stroke-width="3" clip-path="url(#solar-clip-past-below)"/>
                <path d="${dWave}" fill="none" stroke="var(--wg-solar-gold)" stroke-width="3.5" stroke-linecap="round" clip-path="url(#solar-clip-past-above)"/>
                <circle cx="${xSun.toFixed(1)}" cy="${ySun.toFixed(1)}" r="10.5" fill="var(--wg-solar-glow)" opacity="${isSiang ? 1 : 0.45}"/>
                <circle cx="${xSun.toFixed(1)}" cy="${ySun.toFixed(1)}" r="6.5" fill="var(--wg-solar-gold)" opacity="${isSiang ? 1 : 0.65}"/>`;
        }
    }

    class WeatherThemeManager {
        constructor(atmosphereLayer, ikonEl, badgeEl) {
            this.atmosphereLayer = atmosphereLayer;
            this.ikonEl = ikonEl;
            this.badgeEl = badgeEl;

            this.waktuValid = ['pagi', 'siang', 'sore', 'malam'];
            this.cuacaValid = ['cerah', 'berawan', 'mendung', 'hujan'];
            this.labelWaktu = { pagi: 'Pagi', siang: 'Siang', sore: 'Sore', malam: 'Malam' };
            this.labelCuaca = { cerah: 'Cerah', berawan: 'Berawan', mendung: 'Mendung', hujan: 'Hujan' };

            const params = new URLSearchParams(window.location.search);
            this.overrideWaktu = params.get('waktu');
            this.overrideCuaca = params.get('cuaca');
            this.overrideSuasana = params.get('suasana'); // kompatibel parameter lama
            this.atmosferAktif = '';
        }

        _deteksiWaktu(waktuIso) {
            if (this.overrideWaktu && this.waktuValid.includes(this.overrideWaktu)) {
                return this.overrideWaktu;
            }
            const cocokJam = String(waktuIso || '').match(/(\d{2}):(\d{2})/);
            const now = new Date();
            const jam = cocokJam ? Number(cocokJam[1]) : now.getHours();
            const menit = cocokJam ? Number(cocokJam[2]) : now.getMinutes();
            const totalMenit = jam * 60 + menit;

            if (totalMenit >= 5 * 60 && totalMenit < 11 * 60) return 'pagi';
            if (totalMenit >= 11 * 60 && totalMenit < 15 * 60 + 30) return 'siang';
            if (totalMenit >= 15 * 60 + 30 && totalMenit < 18 * 60 + 45) return 'sore';
            return 'malam';
        }

        _deteksiCuaca(kondisiTeks) {
            if (this.overrideCuaca && this.cuacaValid.includes(this.overrideCuaca)) {
                return this.overrideCuaca;
            }
            const kondisi = (kondisiTeks || '').toLowerCase();
            if (/hujan|gerimis|badai|petir/.test(kondisi)) return 'hujan';
            if (/mendung|awan tebal|kabut|berkabut|overcast|asap/.test(kondisi)) return 'mendung';
            if (/berawan/.test(kondisi)) return 'berawan';
            return 'cerah';
        }

        terapkan(kondisiTeks, waktuIso) {
            let waktu = this._deteksiWaktu(waktuIso);
            let cuaca = this._deteksiCuaca(kondisiTeks);
            let isPreview = Boolean(
                (this.overrideWaktu && this.waktuValid.includes(this.overrideWaktu)) ||
                (this.overrideCuaca && this.cuacaValid.includes(this.overrideCuaca))
            );

            // Dukungan parameter URL lama (?suasana=...) jika ?waktu/?cuaca tidak diisi
            if (!isPreview && this.overrideSuasana) {
                const mapLegacy = {
                    pagi: { waktu: 'pagi', cuaca: 'cerah' },
                    senja: { waktu: 'sore', cuaca: 'cerah' },
                    berawan: { waktu: 'siang', cuaca: 'berawan' },
                    mendung: { waktu: 'siang', cuaca: 'mendung' },
                    hujan: { waktu: 'siang', cuaca: 'hujan' },
                    malam: { waktu: 'malam', cuaca: 'cerah' },
                };
                if (mapLegacy[this.overrideSuasana]) {
                    waktu = mapLegacy[this.overrideSuasana].waktu;
                    cuaca = mapLegacy[this.overrideSuasana].cuaca;
                    isPreview = true;
                }
            }

            const isDark = waktu === 'malam' || cuaca === 'hujan' || (waktu === 'sore' && cuaca === 'mendung');
            const tone = isDark ? 'dark' : 'light';

            // Pertahankan data-weather-theme untuk kompatibilitas aturan CSS lama
            let temaLegacy = 'pagi';
            if (isDark) {
                temaLegacy = (cuaca === 'hujan' || (waktu === 'sore' && cuaca === 'mendung')) ? 'hujan' : 'malam';
            } else if (waktu === 'sore') {
                temaLegacy = 'senja';
            } else if (cuaca === 'berawan' || cuaca === 'mendung') {
                temaLegacy = 'berawan';
            }

            document.body.setAttribute('data-weather-theme', temaLegacy);
            document.body.setAttribute('data-time', waktu);
            document.body.setAttribute('data-weather', cuaca);
            document.body.setAttribute('data-tone', tone);

            this.renderIkonCuaca(kondisiTeks, waktu, cuaca);
            this.renderAtmosfer(waktu, cuaca);

            if (this.badgeEl) {
                const akhiran = isPreview ? 'Pratinjau' : 'Otomatis';
                this.badgeEl.textContent = `${this.labelWaktu[waktu]} \u2022 ${this.labelCuaca[cuaca]} \u2022 ${akhiran}`;
            }
        }

        renderIkonCuaca(kondisiTeks, waktu, cuaca) {
            if (!this.ikonEl) return;
            const teks = (kondisiTeks || '').toLowerCase();
            if (cuaca === 'hujan') {
                this.ikonEl.innerHTML =
                    '<svg class="w-20 h-20 wg-cloud-svg" viewBox="0 0 64 64" fill="none">' +
                    '<path class="wg-cloud-shape" d="M18 38h26a9 9 0 001.3-17.9A12 12 0 0022.5 18a10 10 0 00-4.5 20z"/>' +
                    '<path class="wg-rain-stroke" d="M22 44l-3 8M32 44l-3 8M42 44l-3 8" stroke-width="3" stroke-linecap="round"/></svg>';
            } else if (cuaca === 'mendung') {
                this.ikonEl.innerHTML =
                    '<svg class="w-20 h-20 wg-cloud-svg" viewBox="0 0 64 64" fill="none">' +
                    '<path class="wg-cloud-shape" d="M16 44h30a9 9 0 001.3-17.9A12 12 0 0023.5 24a10 10 0 00-7.5 20z"/></svg>';
            } else if (waktu === 'malam' && cuaca === 'berawan') {
                this.ikonEl.innerHTML =
                    '<svg class="w-20 h-20 wg-cloud-svg" viewBox="0 0 64 64" fill="none">' +
                    '<path d="M39 14a12 12 0 108 20.8A10 10 0 0139 14z" fill="#FDE68A"/>' +
                    '<path class="wg-cloud-shape" d="M18 44h26a8 8 0 001.2-15.9A11 11 0 0023.7 26a9 9 0 00-5.7 18z"/></svg>';
            } else if (waktu === 'malam') {
                this.ikonEl.innerHTML =
                    '<svg class="w-20 h-20" viewBox="0 0 64 64" fill="none">' +
                    '<path d="M38 14a18 18 0 1012 31.4A15 15 0 0138 14z" fill="#FDE68A"/>' +
                    '<circle cx="48" cy="18" r="2" fill="#FEF3C7"/><circle cx="20" cy="16" r="1.5" fill="#FEF3C7"/></svg>';
            } else if (cuaca === 'berawan' || /cerah berawan/.test(teks)) {
                const warnaMatahari = waktu === 'sore' ? '#FB923C' : '#FBBF24';
                this.ikonEl.innerHTML =
                    '<svg class="w-20 h-20 wg-cloud-svg" viewBox="0 0 64 64" fill="none">' +
                    `<circle cx="38" cy="24" fill="${warnaMatahari}" r="10"/>` +
                    '<path class="wg-cloud-shape" d="M20 44h24a8 8 0 001.2-15.9A11 11 0 0023.7 26a9 9 0 00-3.7 18z"/></svg>';
            } else {
                const warnaMatahari = waktu === 'sore' ? '#FB923C' : '#FBBF24';
                this.ikonEl.innerHTML =
                    '<svg class="w-20 h-20" viewBox="0 0 64 64" fill="none">' +
                    `<circle cx="32" cy="32" fill="${warnaMatahari}" r="12"/>` +
                    `<path d="M32 10v5M32 49v5M10 32h5M49 32h5M16.4 16.4l3.5 3.5M44.1 44.1l3.5 3.5M47.6 16.4l-3.5 3.5M19.9 44.1l-3.5 3.5" stroke="${warnaMatahari}" stroke-linecap="round" stroke-width="3"/></svg>`;
            }
        }

        renderAtmosfer(waktu, cuaca) {
            const key = `${waktu}-${cuaca}`;
            if (!this.atmosphereLayer || key === this.atmosferAktif) return;
            this.atmosferAktif = key;
            this.atmosphereLayer.replaceChildren();
            const isMobile = window.innerWidth < 768;

            // Pendar cahaya matahari/bulan/senja (diatur warnanya via CSS)
            const glow = document.createElement('div');
            glow.className = 'weather-sky-glow';
            this.atmosphereLayer.append(glow);

            // Bintang hanya pada malam cerah / sedikit pada malam berawan
            if (waktu === 'malam' && (cuaca === 'cerah' || cuaca === 'berawan')) {
                const jml = cuaca === 'cerah' ? (isMobile ? 24 : 44) : (isMobile ? 8 : 16);
                const maksOpacity = cuaca === 'cerah' ? 1 : 0.45;
                for (let i = 0; i < jml; i++) {
                    const s = document.createElement('span');
                    s.className = 'weather-star';
                    const sz = (Math.random() * 2 + 1).toFixed(1) + 'px';
                    s.style.cssText = `width:${sz};height:${sz};top:${(Math.random() * 82).toFixed(1)}%;left:${(Math.random() * 100).toFixed(1)}%;opacity:${maksOpacity};--twinkle-duration:${(Math.random() * 2.5 + 2).toFixed(1)}s;--twinkle-delay:${(Math.random() * 3).toFixed(1)}s;`;
                    this.atmosphereLayer.append(s);
                }
            }

            // Awan berlapis menyesuaikan waktu dan kepekatan cuaca
            if (cuaca === 'berawan' || cuaca === 'mendung' || cuaca === 'hujan') {
                const paletAwan = {
                    pagi: { berawan: 'rgba(255,255,255,0.48)', mendung: 'rgba(226,232,240,0.45)', hujan: 'rgba(203,213,225,0.22)' },
                    siang: { berawan: 'rgba(255,255,255,0.52)', mendung: 'rgba(226,232,240,0.34)', hujan: 'rgba(148,163,184,0.2)' },
                    sore: { berawan: 'rgba(254,215,170,0.38)', mendung: 'rgba(148,163,184,0.22)', hujan: 'rgba(100,116,139,0.22)' },
                    malam: { berawan: 'rgba(100,116,139,0.18)', mendung: 'rgba(71,85,105,0.24)', hujan: 'rgba(51,65,85,0.24)' },
                };
                const warnaAwan = paletAwan[waktu][cuaca];
                const jmlAwan = cuaca === 'berawan' ? 3 : 4;
                for (let i = 0; i < jmlAwan; i++) {
                    const c = document.createElement('div');
                    c.className = 'weather-cloud';
                    c.style.cssText = `top:${4 + i * 15}%;width:${210 + i * 55}px;height:78px;--cloud-duration:${38 + i * 9}s;--cloud-delay:${-i * 11}s;`;
                    c.innerHTML = `<svg viewBox="0 0 200 70" fill="none" class="w-full h-full"><path d="M35 58h125a24 24 0 003-47.8A34 34 0 0097 12a28 28 0 00-62 46z" fill="${warnaAwan}"/></svg>`;
                    this.atmosphereLayer.append(c);
                }
            }

            // Rintik hujan miring (intensitas & warna disesuaikan per waktu)
            if (cuaca === 'hujan') {
                const jml = isMobile ? 38 : (waktu === 'pagi' ? 56 : 78);
                const warnaHujan = waktu === 'malam'
                    ? 'rgba(186, 230, 253, 0.55)'
                    : 'rgba(241, 245, 249, 0.65)';
                const opHujan = waktu === 'pagi' ? 0.34 : (waktu === 'malam' ? 0.32 : 0.44);
                for (let i = 0; i < jml; i++) {
                    const d = document.createElement('span');
                    d.className = 'weather-raindrop';
                    const len = (Math.random() * 24 + 22).toFixed(0);
                    const dur = (Math.random() * 0.45 + 0.72).toFixed(2);
                    const delay = (Math.random() * 1.6).toFixed(2);
                    d.style.cssText = `left:${(Math.random() * 115).toFixed(1)}%;--rain-len:${len}px;--rain-width:${Math.random() > 0.7 ? '1.6px' : '1.1px'};--rain-color:${warnaHujan};--rain-opacity:${(opHujan * (0.6 + Math.random() * 0.5)).toFixed(2)};--rain-duration:${dur}s;--rain-delay:${delay}s;`;
                    this.atmosphereLayer.append(d);
                }
            }
        }
    }

    class FireRiskSimulator {
        constructor(modalEl) {
            this.modalEl = modalEl;
            this.defaults = { dryDays: 1, rain7d: 73.3, maxTemp: 33.1, humidity: 86, wind: 12.3, hotspot: 0 };
            this.sliderIds = ['sim-dry-days', 'sim-rain-7d', 'sim-max-temp', 'sim-humidity', 'sim-wind', 'sim-hotspot'];
            this.pasangEvent();
            this.hitung();
        }

        pasangEvent() {
            this.sliderIds.forEach((id) => {
                const node = byId(id);
                if (node) node.addEventListener('input', () => this.hitung());
            });
            const btnReset = byId('sim-reset-btn');
            if (btnReset) btnReset.addEventListener('click', () => this.reset());
            if (this.modalEl) {
                this.modalEl.addEventListener('click', (e) => {
                    if (e.target === this.modalEl) this.modalEl.close();
                });
            }
            document.querySelectorAll('[data-tutup="fire-risk-modal"]').forEach((btn) => {
                btn.addEventListener('click', () => this.modalEl && this.modalEl.close());
            });
        }

        bukaDanSinkronkan(tabelEl) {
            if (!this.modalEl) return;
            if (tabelEl) {
                tabelEl.querySelectorAll('tr').forEach((tr) => {
                    const nama = (tr.querySelector('th') || {}).textContent?.toLowerCase() || '';
                    const rawVal = (tr.querySelector('td') || {}).textContent || '';
                    const angka = parseFloat(rawVal.replace(/[^\d.-]/g, ''));
                    if (Number.isNaN(angka)) return;
                    if (nama.includes('kering')) byId('sim-dry-days').value = Math.min(30, angka);
                    else if (nama.includes('hujan 7')) byId('sim-rain-7d').value = Math.min(150, angka);
                    else if (nama.includes('suhu')) byId('sim-max-temp').value = Math.min(45, Math.max(20, angka));
                    else if (nama.includes('kelembapan')) byId('sim-humidity').value = Math.min(100, Math.max(10, angka));
                    else if (nama.includes('angin')) byId('sim-wind').value = Math.min(50, angka);
                    else if (nama.includes('hotspot')) byId('sim-hotspot').value = Math.min(20, angka);
                });
            }
            this.hitung();
            this.modalEl.showModal();
        }

        reset() {
            byId('sim-dry-days').value = this.defaults.dryDays;
            byId('sim-rain-7d').value = this.defaults.rain7d;
            byId('sim-max-temp').value = this.defaults.maxTemp;
            byId('sim-humidity').value = this.defaults.humidity;
            byId('sim-wind').value = this.defaults.wind;
            byId('sim-hotspot').value = this.defaults.hotspot;
            this.hitung();
        }

        // Ambang identik dengan FireRiskCalculator di services/risiko.py
        hitung() {
            if (!byId('sim-dry-days')) return;
            const dry = parseFloat(byId('sim-dry-days').value);
            const rain = parseFloat(byId('sim-rain-7d').value);
            const temp = parseFloat(byId('sim-max-temp').value);
            const hum = parseFloat(byId('sim-humidity').value);
            const wind = parseFloat(byId('sim-wind').value);
            const hot = parseFloat(byId('sim-hotspot').value);

            const pDry = dry >= 7 ? 3 : dry >= 4 ? 2 : dry >= 2 ? 1 : 0;
            const pRain = rain < 5 ? 3 : rain < 20 ? 2 : rain <= 50 ? 1 : 0;
            const pTemp = temp >= 35 ? 3 : temp >= 33 ? 2 : temp >= 30 ? 1 : 0;
            const pHum = hum < 55 ? 3 : hum < 70 ? 2 : hum <= 80 ? 1 : 0;
            const pWind = wind >= 30 ? 3 : wind >= 20 ? 2 : wind >= 10 ? 1 : 0;
            const pHot = hot >= 10 ? 3 : hot >= 3 ? 2 : hot >= 1 ? 1 : 0;

            byId('sim-dry-days-val').textContent = dry + ' hari';
            byId('sim-rain-7d-val').textContent = rain.toFixed(1) + ' mm';
            byId('sim-max-temp-val').textContent = temp.toFixed(1) + ' \u00b0C';
            byId('sim-humidity-val').textContent = hum + '%';
            byId('sim-wind-val').textContent = wind.toFixed(1) + ' km/jam';
            byId('sim-hotspot-val').textContent = hot + ' titik';

            const setPts = (id, pts) => {
                const node = byId(id);
                node.textContent = pts + '/3 poin';
                node.className = 'font-bold tabular-nums ' + (
                    pts === 3 ? 'text-red-500' : pts === 2 ? 'text-amber-500' : 'text-sky-600'
                );
            };
            setPts('sim-dry-days-pts', pDry);
            setPts('sim-rain-7d-pts', pRain);
            setPts('sim-max-temp-pts', pTemp);
            setPts('sim-humidity-pts', pHum);
            setPts('sim-wind-pts', pWind);
            setPts('sim-hotspot-pts', pHot);

            const total = pDry + pRain + pTemp + pHum + pWind + pHot;
            const pct = Math.floor((total / 18) * 100 + 0.5);
            byId('sim-total-score').textContent = `${total} / 18 poin (${pct}%)`;

            const badge = byId('sim-risk-badge');
            if (pct <= 25) {
                badge.textContent = 'Rendah';
                badge.className = 'inline-flex items-center px-3 py-1 rounded-full text-xs font-bold wg-badge-emerald';
            } else if (pct <= 50) {
                badge.textContent = 'Sedang';
                badge.className = 'inline-flex items-center px-3 py-1 rounded-full text-xs font-bold wg-badge-amber';
            } else if (pct <= 75) {
                badge.textContent = 'Tinggi';
                badge.className = 'inline-flex items-center px-3 py-1 rounded-full text-xs font-bold wg-badge-orange';
            } else {
                badge.textContent = 'Sangat tinggi';
                badge.className = 'inline-flex items-center px-3 py-1 rounded-full text-xs font-bold wg-badge-red';
            }
        }
    }

    class RadarMapController {
        constructor(containerEl, judulEl, statusEl, controls = {}) {
            this.containerEl = containerEl;
            this.judulEl = judulEl;
            this.statusEl = statusEl;
            this.controls = controls || {};

            this.peta = null;
            this.layerBaseGray = null;
            this.layerLabelsGray = null;
            this.layerSatelit = null;
            this.markerLokasi = null;

            this.frames = [];
            this.frameIdx = 0;
            this.isPlaying = false;
            this.animTimer = null;
            this.cacheDiambilPada = 0;
            this.cacheTtlMs = 10 * 60 * 1000;
            this.eventKontrolTerpasang = false;

            this.mode = 'radar';
            this.suhuAktif = null;
            this.koordinatAktif = {
                lat: LOKASI_BAWAAN.lat,
                lon: LOKASI_BAWAAN.lon,
                label: LOKASI_BAWAAN.nama,
            };
            this.tileErrorShown = false;
        }

        _escapeHtml(teks) {
            return String(teks || '').replace(/[&<>"']/g, (c) => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;',
            }[c]));
        }

        _buatIkonSuhu() {
            const angka = (this.suhuAktif === null || this.suhuAktif === undefined || Number.isNaN(Number(this.suhuAktif)))
                ? '--'
                : String(Math.round(Number(this.suhuAktif)));
            const labelAman = this._escapeHtml(this.koordinatAktif.label);
            return L.divIcon({
                className: 'wg-temp-pin-wrap',
                iconSize: [0, 0],
                iconAnchor: [0, 0],
                html: `<div class="wg-temp-pin">
                    <span class="wg-temp-pin-circle">${angka}&deg;</span>
                    <span class="wg-temp-pin-label">${labelAman}</span>
                </div>`,
            });
        }

        _setStatus(teks, pakaiLinkRainViewer = false) {
            if (!this.statusEl) return;
            this.statusEl.replaceChildren(document.createTextNode(teks));
            if (pakaiLinkRainViewer) {
                const link = document.createElement('a');
                link.href = 'https://www.rainviewer.com/';
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.className = 'text-sky-600 hover:underline';
                link.textContent = 'RainViewer';
                this.statusEl.append(link, document.createTextNode(' & Esri.'));
            }
        }

        _setJudul(teks) {
            if (this.judulEl) this.judulEl.textContent = teks;
        }

        _pasangEventKontrol() {
            if (this.eventKontrolTerpasang) return;
            this.eventKontrolTerpasang = true;

            const { controlsEl, playBtn, sliderEl } = this.controls;
            if (controlsEl) {
                if (window.L && L.DomEvent) {
                    L.DomEvent.disableClickPropagation(controlsEl);
                    L.DomEvent.disableScrollPropagation(controlsEl);
                }
                controlsEl.addEventListener('pointerdown', (e) => e.stopPropagation());
                controlsEl.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
            }
            if (playBtn) {
                playBtn.addEventListener('click', () => this.toggleAnimasi());
            }
            if (sliderEl) {
                sliderEl.addEventListener('input', () => {
                    this.hentikanAnimasi();
                    this._tampilkanFrame(Number(sliderEl.value));
                    const aktif = this.frames[this.frameIdx];
                    if (aktif) {
                        this._setStatus(`Radar hujan (${aktif.waktuTeks}) \u2022 Weather data by `, true);
                    }
                });
            }
            document.addEventListener('visibilitychange', () => {
                if (document.hidden && this.isPlaying) this.hentikanAnimasi();
            });
        }

        _perbaruiVisibilitasKontrol() {
            const { controlsEl, sliderEl } = this.controls;
            if (!controlsEl) return;
            const tampil = this.mode === 'radar' && this.frames.length > 1;
            controlsEl.hidden = !tampil;
            if (sliderEl && this.frames.length > 0) {
                sliderEl.min = '0';
                sliderEl.max = String(this.frames.length - 1);
                sliderEl.value = String(this.frameIdx);
            }
        }

        _perbaruiTombolPlay() {
            const { playBtn, playIcon, pauseIcon } = this.controls;
            if (!playBtn) return;
            playBtn.setAttribute('aria-pressed', String(this.isPlaying));
            playBtn.setAttribute('aria-label', this.isPlaying ? 'Jeda animasi radar hujan' : 'Putar animasi radar hujan');
            playBtn.title = this.isPlaying ? 'Jeda animasi' : 'Putar animasi';
            if (playIcon) playIcon.classList.toggle('hidden', this.isPlaying);
            if (pauseIcon) pauseIcon.classList.toggle('hidden', !this.isPlaying);
        }

        _buatLayerFrame(frame) {
            if (frame.layer) return frame.layer;
            frame.layer = L.tileLayer(frame.tileUrl, {
                maxNativeZoom: 7,
                maxZoom: 14,
                opacity: 0,
                pane: 'wgRadarPane',
            });
            frame.layer.on('tileerror', () => {
                if (!this.tileErrorShown && this.mode === 'radar') {
                    this.tileErrorShown = true;
                    this._setStatus('Sebagian petak radar gagal dimuat. Sumber: ', true);
                }
            });
            return frame.layer;
        }

        _pastikanSemuaLayerTerpasang() {
            if (!this.peta) return;
            this.frames.forEach((frame) => {
                const layer = this._buatLayerFrame(frame);
                if (!this.peta.hasLayer(layer)) layer.addTo(this.peta);
            });
        }

        _bersihkanSemuaLayerRadar() {
            this.hentikanAnimasi();
            if (this.peta) {
                this.frames.forEach((frame) => {
                    if (frame.layer && this.peta.hasLayer(frame.layer)) {
                        this.peta.removeLayer(frame.layer);
                    }
                });
            }
            this.frames = [];
            this.frameIdx = 0;
        }

        _tampilkanFrame(idx, hanyaFrameIni = false) {
            if (this.frames.length === 0) return;
            const i = Math.max(0, Math.min(this.frames.length - 1, Number(idx) || 0));
            this.frameIdx = i;
            const aktif = this.frames[i];

            if (this.peta && this.mode === 'radar') {
                const layerAktif = this._buatLayerFrame(aktif);
                if (!this.peta.hasLayer(layerAktif)) layerAktif.addTo(this.peta);
                this.frames.forEach((frame, k) => {
                    if (!frame.layer || !this.peta.hasLayer(frame.layer)) return;
                    if (k === i) {
                        frame.layer.setOpacity(0.72);
                    } else if (!hanyaFrameIni || frame.layer.options.opacity > 0) {
                        frame.layer.setOpacity(0);
                    }
                });
            }

            if (this.controls.sliderEl) this.controls.sliderEl.value = String(i);
            if (this.controls.waktuEl) this.controls.waktuEl.textContent = aktif.waktuTeks;
        }

        toggleAnimasi() {
            if (this.isPlaying) {
                this.hentikanAnimasi();
                const aktif = this.frames[this.frameIdx];
                if (aktif) {
                    this._setStatus(`Radar hujan (${aktif.waktuTeks}) \u2022 Weather data by `, true);
                }
            } else {
                this.mulaiAnimasi();
            }
        }

        mulaiAnimasi() {
            if (!this.peta || this.mode !== 'radar' || this.frames.length < 2) return;
            this.isPlaying = true;
            this._perbaruiTombolPlay();
            this._pastikanSemuaLayerTerpasang();

            // Jika sedang di frame terbaru, mulai ulang dari 2 jam lalu
            if (this.frameIdx >= this.frames.length - 1) {
                this._tampilkanFrame(0);
            } else {
                this._tampilkanFrame(this.frameIdx);
            }
            this._setStatus('Animasi radar 2 jam terakhir aktif \u2022 Weather data by ', true);
            this._jadwalTick();
        }

        _jadwalTick() {
            clearTimeout(this.animTimer);
            if (!this.isPlaying || this.mode !== 'radar') return;
            const jedaMs = this.frameIdx === this.frames.length - 1 ? 1300 : 750;
            this.animTimer = setTimeout(() => {
                if (!this.isPlaying || this.mode !== 'radar') return;
                const berikut = (this.frameIdx + 1) % this.frames.length;
                this._tampilkanFrame(berikut);
                this._jadwalTick();
            }, jedaMs);
        }

        hentikanAnimasi() {
            this.isPlaying = false;
            clearTimeout(this.animTimer);
            this.animTimer = null;
            this._perbaruiTombolPlay();
        }

        siapkanPeta(modeAwal = 'radar') {
            this.mode = modeAwal === 'satelit' ? 'satelit' : 'radar';
            if (this.peta || !this.containerEl) return;
            if (!window.L) {
                this._setStatus('Pustaka Leaflet belum dimuat. Pastikan skrip Leaflet berada di atas main.js.');
                return;
            }

            this.peta = L.map(this.containerEl, {
                center: [this.koordinatAktif.lat, this.koordinatAktif.lon],
                zoom: 8,
                minZoom: 5,
                maxZoom: 14,
                zoomControl: false,
                attributionControl: false,
                scrollWheelZoom: false,
            });

            const radarPane = this.peta.createPane('wgRadarPane');
            radarPane.style.zIndex = '250';
            radarPane.classList.add('wg-radar-pane');

            const labelsPane = this.peta.createPane('wgLabelsPane');
            labelsPane.style.zIndex = '350';
            labelsPane.style.pointerEvents = 'none';

            this.layerBaseGray = L.tileLayer(
                'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
                { maxZoom: 16 }
            );

            this.layerLabelsGray = L.tileLayer(
                'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
                { maxZoom: 16, pane: 'wgLabelsPane' }
            );

            this.layerSatelit = L.tileLayer(
                'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
                { maxZoom: 16 }
            );

            this.markerLokasi = L.marker(
                [this.koordinatAktif.lat, this.koordinatAktif.lon],
                { icon: this._buatIkonSuhu(), interactive: false }
            ).addTo(this.peta);

            this._pasangEventKontrol();
            this.setMode(this.mode);
            setTimeout(() => {
                if (this.peta) this.peta.invalidateSize();
            }, 150);
        }

        fokusKeLokasi(lat, lon, label) {
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
            this.koordinatAktif = {
                lat,
                lon,
                label: label || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
            };
            if (!this.peta) return;

            this.peta.setView([lat, lon], 8, { animate: true });
            if (this.markerLokasi) {
                this.markerLokasi.setLatLng([lat, lon]);
                this.markerLokasi.setIcon(this._buatIkonSuhu());
            }
        }

        perbaruiSuhu(suhu, labelOpsional) {
            this.suhuAktif = suhu;
            if (labelOpsional) this.koordinatAktif.label = labelOpsional;
            if (this.markerLokasi) {
                this.markerLokasi.setIcon(this._buatIkonSuhu());
            }
        }

        setMode(mode) {
            this.mode = mode === 'satelit' ? 'satelit' : 'radar';
            if (this.mode === 'satelit') {
                this.hentikanAnimasi();
                this._perbaruiVisibilitasKontrol();
                this._setJudul('Citra Satelit \u2022 Esri');
                if (this.peta) {
                    if (this.layerBaseGray && this.peta.hasLayer(this.layerBaseGray)) {
                        this.peta.removeLayer(this.layerBaseGray);
                    }
                    if (this.layerLabelsGray && this.peta.hasLayer(this.layerLabelsGray)) {
                        this.peta.removeLayer(this.layerLabelsGray);
                    }
                    this.frames.forEach((frame) => {
                        if (frame.layer && this.peta.hasLayer(frame.layer)) {
                            this.peta.removeLayer(frame.layer);
                        }
                    });
                    if (!this.peta.hasLayer(this.layerSatelit)) this.layerSatelit.addTo(this.peta);
                }
                this._setStatus('Citra satelit aktif \u2022 Sumber: Esri World Imagery (geser atau klik dua kali untuk memperbesar).');
                return;
            }

            this._setJudul('Radar Hujan \u2022 RainViewer');
            if (this.peta) {
                if (this.layerSatelit && this.peta.hasLayer(this.layerSatelit)) {
                    this.peta.removeLayer(this.layerSatelit);
                }
                if (!this.peta.hasLayer(this.layerBaseGray)) this.layerBaseGray.addTo(this.peta);
                if (!this.peta.hasLayer(this.layerLabelsGray)) this.layerLabelsGray.addTo(this.peta);
                this.muatOverlayRainViewer();
            }
        }

        async muatOverlayRainViewer() {
            this.tileErrorShown = false;
            const kini = Date.now();
            if (this.frames.length > 0 && kini - this.cacheDiambilPada < this.cacheTtlMs) {
                this._perbaruiVisibilitasKontrol();
                this._tampilkanFrame(this.frameIdx, true);
                const aktif = this.frames[this.frameIdx];
                this._setStatus(`Radar hujan (${aktif.waktuTeks}) \u2022 Weather data by `, true);
                return;
            }

            this._setStatus('Memuat citra radar hujan 2 jam terakhir dari RainViewer...');
            try {
                const res = await fetch('https://api.rainviewer.com/public/weather-maps.json');
                if (!res.ok) throw new Error('HTTP ' + res.status);
                const data = await res.json();
                const past = data && data.radar && Array.isArray(data.radar.past) ? data.radar.past : [];
                if (past.length === 0) throw new Error('Frame radar belum tersedia.');

                const host = data.host || 'https://tilecache.rainviewer.com';
                const pastTerbaru = past.slice(-13);

                this._bersihkanSemuaLayerRadar();
                this.frames = pastTerbaru.map((frame) => ({
                    time: frame.time,
                    waktuTeks: new Date(frame.time * 1000).toLocaleTimeString('id-ID', {
                        hour: '2-digit',
                        minute: '2-digit',
                    }),
                    tileUrl: `${host}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`,
                    layer: null,
                }));
                this.cacheDiambilPada = kini;

                if (this.mode !== 'radar') return;
                this.frameIdx = this.frames.length - 1;
                this._perbaruiVisibilitasKontrol();
                this._tampilkanFrame(this.frameIdx, true);
                const terbaru = this.frames[this.frameIdx];
                this._setStatus(`Radar hujan (${terbaru.waktuTeks}) \u2022 Weather data by `, true);
            } catch {
                if (this.mode === 'radar') {
                    this._perbaruiVisibilitasKontrol();
                    this._setStatus('Peta dasar aktif, namun layer radar hujan RainViewer sementara tidak dapat dimuat.');
                }
            }
        }
    }

    class WeatherDashboard {
        constructor(api) {
            this.api = api;
            this.hourlyChart = new HourlyChartRenderer(
                byId('hourly-scroll-track'),
                byId('hourly-curve-stage'),
                byId('ringkasan-jam')
            );
            this.solarWave = new SolarWaveRenderer(
                byId('solar-wave-svg'),
                byId('param-terbit'),
                byId('param-terbenam')
            );
            this.themeManager = new WeatherThemeManager(
                byId('weather-atmosphere-layer'),
                byId('ikon-cuaca'),
                byId('badge-suasana')
            );
            this.simulator = new FireRiskSimulator(byId('fire-risk-modal'));
            this.radarMap = new RadarMapController(
                byId('peta-radar-mini'),
                byId('radar-mode-judul'),
                byId('status-radar'),
                {
                    controlsEl: byId('radar-anim-controls'),
                    playBtn: byId('btn-radar-play'),
                    playIcon: byId('icon-radar-play'),
                    pauseIcon: byId('icon-radar-pause'),
                    sliderEl: byId('radar-frame-slider'),
                    waktuEl: byId('radar-frame-waktu'),
                }
            );
            this.daftarProvinsi = [];
            this.lokasiAktif = null;
            this.permintaanTerakhir = 0;
            this.timerCari = null;
            this.hariTerbukaIdx = 0;
        }

        namaHari(tanggal, urutan) {
            if (urutan === 0) return 'Hari ini';
            const [y, m, d] = tanggal.split('-').map(Number);
            return NAMA_HARI[new Date(y, m - 1, d).getDay()];
        }

        arahDariDerajat(derajat) {
            if (derajat === null || derajat === undefined || Number.isNaN(Number(derajat))) {
                return null;
            }
            const normal = ((Number(derajat) % 360) + 360) % 360;
            const idx = Math.round(normal / 22.5) % 16;
            return { derajat: normal, ...ARAH_KOMPAS[idx] };
        }

        perbaruiStatusData(nyata, isiTeks) {
            const judul = byId('catatan-judul');
            const isi = byId('catatan-isi');
            const dot = byId('catatan-dot');
            const bar = document.querySelector('.catatan-data');
            if (judul) judul.textContent = nyata ? 'Data cuaca nyata.' : 'Data contoh.';
            if (isi && isiTeks) isi.textContent = isiTeks;
            if (dot) {
                dot.className = nyata
                    ? 'w-2 h-2 rounded-full bg-emerald-500 shrink-0'
                    : 'w-2 h-2 rounded-full bg-amber-500 shrink-0';
            }
            if (bar) bar.classList.toggle('is-live', Boolean(nyata));
        }

        tampilkanCuaca(d) {
            byId('suhu').textContent = GeoUtils.formatAngka(d.suhu);
            byId('kondisi').textContent = d.kondisi;
            byId('kelembapan').textContent = GeoUtils.formatAngka(d.kelembapan, '%');
            byId('angin').textContent = GeoUtils.formatAngka(d.angin, ' km/jam');
            byId('curah').textContent = (d.curah_hujan === null || d.curah_hujan === undefined)
                ? '-'
                : Number(d.curah_hujan.toFixed(1)) + ' mm';
            byId('peluang').textContent = GeoUtils.formatAngka(d.peluang_hujan, '%');

            const jamCuaca = String(d.waktu || '').slice(11, 16);
            const jamAmbil = new Date(d.diperbarui).toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
            });
            byId('meta-cuaca').textContent =
                `Cuaca pukul ${jamCuaca} ${d.zona_waktu || ''}. Data diambil pukul ${jamAmbil}` +
                `${d.dari_cache ? ' (dari cache)' : ''}. Sumber: Open-Meteo.com.`;
            this.themeManager.terapkan(d.kondisi, d.waktu);
            this.radarMap.perbaruiSuhu(
                d.suhu,
                this.lokasiAktif?.nama || this.lokasiAktif?.provinsi || this.lokasiAktif?.label
            );
        }

        _formatTanggalPendek(tanggalIso) {
            const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
            const bagian = String(tanggalIso || '').split('-').map(Number);
            if (bagian.length !== 3 || bagian.some(Number.isNaN)) return '';
            return `${bagian[2]} ${bulan[bagian[1] - 1] || ''}`;
        }

        _kategoriUv(uv) {
            if (uv <= 2) return 'Rendah';
            if (uv <= 5) return 'Sedang';
            if (uv <= 7) return 'Tinggi';
            if (uv <= 10) return 'Sangat Tinggi';
            return 'Ekstrem';
        }

        _ikonHariSvg(kode, kondisiTeks) {
            const k = (kondisiTeks || '').toLowerCase();
            if ((kode !== null && kode !== undefined && kode >= 95) || /badai|petir/.test(k)) {
                return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                    '<path d="M6.5 15h10.5a4 4 0 00.6-7.95A5.5 5.5 0 007.2 6.8 3.8 3.8 0 006.5 15z"/>' +
                    '<path d="M12.5 15l-2 4h3l-1.5 3"/></svg>';
            }
            if ((kode !== null && kode !== undefined && kode >= 51) || /hujan|gerimis/.test(k)) {
                return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                    '<path d="M6.5 14h10.5a4 4 0 00.6-7.95A5.5 5.5 0 007.2 5.8 3.8 3.8 0 006.5 14z"/>' +
                    '<path d="M9 17.5l-1 2.5M13 17.5l-1 2.5M17 17.5l-1 2.5"/></svg>';
            }
            if (/cerah berawan/.test(k) || kode === 1) {
                return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                    '<path d="M12 2.5v1.8M18.3 4.8l-1.3 1.3M21.5 11h-1.8M16.5 10.5a4 4 0 00-7-2"/>' +
                    '<path d="M6 19h9.5a3.5 3.5 0 00.5-6.95A4.8 4.8 0 007 11.4 3.4 3.4 0 006 19z"/></svg>';
            }
            if (/berawan|mendung|kabut/.test(k) || kode === 2 || kode === 3 || kode === 45 || kode === 48) {
                return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                    '<path d="M6.5 18h10.5a4 4 0 00.6-7.95A5.5 5.5 0 007.2 9.8 3.8 3.8 0 006.5 18z"/></svg>';
            }
            return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                '<circle cx="12" cy="12" r="4"/>' +
                '<path d="M12 2.5v2M12 19.5v2M4.5 12h-2M21.5 12h-2M6.3 6.3L4.9 4.9M19.1 19.1l-1.4-1.4M17.7 6.3l1.4-1.4M4.9 19.1l1.4-1.4"/></svg>';
        }

        tampilkanPerHari(daftar) {
            const ul = byId('daftar-hari');
            if (!ul || !Array.isArray(daftar)) return;
            ul.replaceChildren();

            const mins = daftar.map((h) => Number(h.suhu_min)).filter((n) => Number.isFinite(n));
            const maks = daftar.map((h) => Number(h.suhu_maks)).filter((n) => Number.isFinite(n));
            const minGlobal = mins.length ? Math.min(...mins) : 22;
            const maksGlobal = maks.length ? Math.max(...maks) : 34;
            const rentangGlobal = Math.max(1, maksGlobal - minGlobal);

            if (this.hariTerbukaIdx === undefined || this.hariTerbukaIdx >= daftar.length) {
                this.hariTerbukaIdx = 0;
            }

            const buatDetail = (label, nilai, kelasTambahan = '') => {
                const kelas = kelasTambahan ? `hari-detail-item ${kelasTambahan}` : 'hari-detail-item';
                const el = GeoUtils.buatEl('div', kelas);
                el.append(document.createTextNode(`${label}: `), GeoUtils.buatEl('strong', '', nilai));
                return el;
            };

            const chevronSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

            daftar.forEach((h, i) => {
                const terbuka = i === this.hariTerbukaIdx;
                const li = GeoUtils.buatEl('li', terbuka ? 'hari-item is-open' : 'hari-item');

                const btn = GeoUtils.buatEl('button', 'hari-trigger');
                btn.type = 'button';
                btn.setAttribute('aria-expanded', String(terbuka));
                btn.setAttribute('aria-controls', `hari-detail-${i}`);

                const ikon = GeoUtils.buatEl('span', 'hari-ikon');
                ikon.setAttribute('aria-hidden', 'true');
                ikon.innerHTML = this.hourlyChart.ikonCuacaKecilSvg(
                    h.kode_cuaca ?? null,
                    h.peluang_hujan_maks ?? 0,
                    12,
                    h.kondisi
                );

                const labelWrap = GeoUtils.buatEl('span', 'hari-label');
                labelWrap.append(
                    GeoUtils.buatEl('span', 'hari-nama', this.namaHari(h.tanggal, i)),
                    GeoUtils.buatEl('span', 'hari-tanggal', this._formatTanggalPendek(h.tanggal))
                );

                const pillHujan = GeoUtils.buatEl(
                    'span',
                    'hari-peluang',
                    GeoUtils.formatAngka(h.peluang_hujan_maks, '%')
                );

                const minHari = Number(h.suhu_min);
                const maksHari = Number(h.suhu_maks);
                let leftPct = 0;
                let widthPct = 100;
                if (Number.isFinite(minHari) && Number.isFinite(maksHari)) {
                    leftPct = Math.max(0, Math.min(86, ((minHari - minGlobal) / rentangGlobal) * 100));
                    const lebarAsli = ((maksHari - minHari) / rentangGlobal) * 100;
                    widthPct = Math.min(100 - leftPct, Math.max(14, lebarAsli));
                }

                const barFill = GeoUtils.buatEl('span', 'hari-bar-fill');
                barFill.style.setProperty('--bar-left', `${leftPct.toFixed(1)}%`);
                barFill.style.setProperty('--bar-width', `${widthPct.toFixed(1)}%`);

                const barTrack = GeoUtils.buatEl('span', 'hari-bar-track');
                barTrack.append(barFill);

                const rentangWrap = GeoUtils.buatEl('span', 'hari-rentang-wrap');
                rentangWrap.append(
                    GeoUtils.buatEl('span', 'hari-suhu-min', GeoUtils.formatAngka(h.suhu_min, '\u00b0')),
                    barTrack,
                    GeoUtils.buatEl('span', 'hari-suhu-maks', GeoUtils.formatAngka(h.suhu_maks, '\u00b0'))
                );

                const chevron = GeoUtils.buatEl('span', 'hari-chevron');
                chevron.innerHTML = chevronSvg;

                btn.append(ikon, labelWrap, pillHujan, rentangWrap, chevron);

                const collapse = GeoUtils.buatEl('div', 'hari-panel-collapse');
                collapse.id = `hari-detail-${i}`;
                collapse.setAttribute('aria-hidden', String(!terbuka));

                const inner = GeoUtils.buatEl('div', 'hari-panel-inner');
                const box = GeoUtils.buatEl('div', 'hari-detail-box');

                const lembap = h.kelembapan_rata ?? h.kelembapan;
                const angin = h.angin_maks ?? h.angin;
                const uv = h.indeks_uv_maks ?? h.indeks_uv;
                const curah = h.curah_hujan ?? h.curah_hujan_total;
                const angkaValid = (v) => v !== null && v !== undefined && v !== '' && !Number.isNaN(Number(v));

                const lembapTeks = !angkaValid(lembap) ? '-' : `${Math.round(Number(lembap))}%`;
                const anginTeks = !angkaValid(angin) ? '-' : `${Math.round(Number(angin))} km/jam`;
                let uvTeks = '-';
                if (angkaValid(uv)) {
                    const u = Number(uv);
                    const angkaUv = Number.isInteger(u) ? String(u) : u.toFixed(1);
                    uvTeks = `${angkaUv} (${this._kategoriUv(u)})`;
                }
                const curahTeks = !angkaValid(curah) ? '-' : `${Number(curah).toFixed(1)} mm`;

                box.append(
                    buatDetail('Kondisi', h.kondisi || '-', 'hari-detail-kondisi'),
                    buatDetail('Kelembapan', lembapTeks),
                    buatDetail('Angin', anginTeks),
                    buatDetail('Indeks UV', uvTeks),
                    buatDetail('Curah hujan', curahTeks)
                );
                inner.append(box);
                collapse.append(inner);

                btn.addEventListener('click', () => {
                    const sedangTerbuka = li.classList.contains('is-open');
                    ul.querySelectorAll('.hari-item.is-open').forEach((item) => {
                        item.classList.remove('is-open');
                        item.querySelector('.hari-trigger')?.setAttribute('aria-expanded', 'false');
                        item.querySelector('.hari-panel-collapse')?.setAttribute('aria-hidden', 'true');
                    });
                    if (!sedangTerbuka) {
                        li.classList.add('is-open');
                        btn.setAttribute('aria-expanded', 'true');
                        collapse.setAttribute('aria-hidden', 'false');
                        this.hariTerbukaIdx = i;
                    } else {
                        this.hariTerbukaIdx = -1;
                    }
                });

                li.append(btn, collapse);
                ul.append(li);
            });
        }
        tampilkanParameterLengkap(cuaca, aqi) {
            // 1. Indeks UV
            const uv = cuaca.indeks_uv;
            const uvNilai = byId('param-uv-nilai');
            const uvStatus = byId('param-uv-status');
            const uvTitik = byId('param-uv-titik');
            if (uvNilai && uv !== null && uv !== undefined) {
                const u = Number(uv);
                uvNilai.textContent = Number.isInteger(u) ? String(u) : u.toFixed(1);
                if (uvTitik) uvTitik.style.left = Math.min(100, Math.max(0, (u / 11) * 100)).toFixed(1) + '%';
                if (uvStatus) {
                    if (u <= 2) { uvStatus.textContent = 'Rendah'; uvStatus.className = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold wg-badge-emerald mt-2'; }
                    else if (u <= 5) { uvStatus.textContent = 'Sedang'; uvStatus.className = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold wg-badge-amber mt-2'; }
                    else if (u <= 7) { uvStatus.textContent = 'Tinggi'; uvStatus.className = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold wg-badge-orange mt-2'; }
                    else { uvStatus.textContent = u <= 10 ? 'Sangat Tinggi' : 'Ekstrem'; uvStatus.className = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold wg-badge-red mt-2'; }
                }
            }

            // 2. Kelembapan & Titik Embun
            const rh = cuaca.kelembapan;
            if (byId('param-rh-nilai')) byId('param-rh-nilai').textContent = GeoUtils.formatAngka(rh, '%');
            if (byId('param-rh-bar') && rh !== null && rh !== undefined) {
                byId('param-rh-bar').style.width = Math.min(100, Math.max(0, Number(rh))) + '%';
            }
            if (byId('param-embun-teks')) {
                const embun = cuaca.titik_embun;
                byId('param-embun-teks').textContent = (embun === null || embun === undefined)
                    ? 'Data titik embun belum tersedia untuk lokasi ini.'
                    : `Titik embun sekitar ${Math.round(embun)}\u00b0C. Menunjukkan tingkat kelembapan udara permukaan.`;
            }

            // 3. Siklus Surya
            this.solarWave.render(cuaca.terbit, cuaca.terbenam, String(cuaca.waktu || '').slice(11, 16));

            // 4. Arah & Kecepatan Angin
            if (byId('param-angin-nilai')) byId('param-angin-nilai').textContent = GeoUtils.formatAngka(cuaca.angin);
            const arah = this.arahDariDerajat(cuaca.arah_angin);
            if (arah) {
                if (byId('param-angin-jarum')) {
                    byId('param-angin-jarum').setAttribute('transform', `rotate(${arah.derajat} 40 40)`);
                }
                if (byId('param-angin-arah')) {
                    byId('param-angin-arah').textContent = `Arah: ${arah.kode} (${arah.nama})`;
                }
            }
            if (byId('param-angin-gust')) {
                byId('param-angin-gust').textContent =
                    `Hembusan (Gusts): ${GeoUtils.formatAngka(cuaca.hembusan_angin, ' km/jam')}`;
            }

            // 5. Tekanan Udara
            const tek = cuaca.tekanan;
            const tekStatus = byId('param-tekanan-status');
            if (byId('param-tekanan-nilai')) byId('param-tekanan-nilai').textContent = GeoUtils.formatAngka(tek);
            if (tek !== null && tek !== undefined) {
                const p = Number(tek);
                if (byId('param-tekanan-bar')) {
                    byId('param-tekanan-bar').style.width = Math.min(100, Math.max(5, ((p - 980) / 60) * 100)).toFixed(0) + '%';
                }
                if (tekStatus && byId('param-tekanan-teks')) {
                    if (p < 1005) {
                        tekStatus.textContent = 'Rendah';
                        tekStatus.className = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold wg-badge-amber mt-2';
                        byId('param-tekanan-teks').textContent = 'Tekanan udara rendah, potensi awan tebal atau hujan meningkat.';
                    } else if (p <= 1020) {
                        tekStatus.textContent = 'Normal';
                        tekStatus.className = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold wg-badge-emerald mt-2';
                        byId('param-tekanan-teks').textContent = 'Tekanan udara stabil, menandakan kondisi cuaca cenderung tenang.';
                    } else {
                        tekStatus.textContent = 'Tinggi';
                        tekStatus.className = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold wg-badge-sky mt-2';
                        byId('param-tekanan-teks').textContent = 'Tekanan udara tinggi, kondisi langit cenderung lebih cerah.';
                    }
                }
            }

            // 6. Kualitas Udara
            const aqiNilai = byId('param-aqi-nilai');
            const aqiStatus = byId('param-aqi-status');
            const aqiBar = byId('param-aqi-bar');
            const aqiTeks = byId('param-aqi-teks');
            if (aqi && aqi.us_aqi !== null && aqi.us_aqi !== undefined) {
                const val = Number(aqi.us_aqi);
                if (aqiNilai) aqiNilai.textContent = String(Math.round(val));
                if (aqiStatus) {
                    aqiStatus.textContent = aqi.status_aqi;
                    let cls = 'wg-badge-emerald';
                    let barCls = 'bg-emerald-500';
                    if (val > 150) { cls = 'wg-badge-red'; barCls = 'bg-red-500'; }
                    else if (val > 100) { cls = 'wg-badge-orange'; barCls = 'bg-orange-500'; }
                    else if (val > 50) { cls = 'wg-badge-amber'; barCls = 'bg-amber-400'; }
                    aqiStatus.className = `inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${cls} mt-2`;
                    if (aqiBar) {
                        aqiBar.className = `h-full rounded-full ${barCls}`;
                        aqiBar.style.width = Math.min(100, Math.max(5, (val / 300) * 100)).toFixed(0) + '%';
                    }
                }
                if (aqiTeks) {
                    const pm25 = aqi.pm2_5 !== null && aqi.pm2_5 !== undefined ? Number(aqi.pm2_5).toFixed(1) : '-';
                    aqiTeks.textContent = `Indikator PM2.5: ${pm25} \u00b5g/m\u00b3 \u2022 Pantau lonjakan asap di sekitar titik karhutla.`;
                }
            } else if (aqiTeks) {
                aqiTeks.textContent = 'Data kualitas udara sementara tidak tersedia untuk lokasi ini.';
            }

            const badgeParam = byId('badge-parameter');
            if (badgeParam) {
                badgeParam.textContent = aqi
                    ? 'Data nyata \u2022 Open-Meteo & Air Quality API'
                    : 'Data nyata \u2022 Open-Meteo (AQI sementara belum tersedia)';
                badgeParam.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold wg-badge-emerald';
            }
        }

        tampilkanKewaspadaan(d) {
            const tingkat = d.kategori.toLowerCase().replace(' ', '-');
            byId('kategori').textContent = d.kategori;
            byId('kategori').dataset.tingkat = tingkat;
            byId('skor-teks').textContent = `Skor ${d.skor} dari ${d.skor_maks} poin (${d.persen}%)`;
            byId('skala').style.setProperty('--skor', d.persen);
            byId('skala').setAttribute('aria-label', `Skala kewaspadaan: skor ${d.persen} persen, kategori ${d.kategori}`);

            const badan = byId('badan-faktor');
            badan.replaceChildren();
            d.faktor.forEach((f) => {
                const tr = GeoUtils.buatEl('tr');
                const nama = GeoUtils.buatEl('th', '', f.nama);
                nama.scope = 'row';
                const nilai = f.satuan === '%' ? `${f.nilai}%` : `${f.nilai} ${f.satuan}`;
                tr.append(nama, GeoUtils.buatEl('td', '', nilai), GeoUtils.buatEl('td', '', `${f.poin} dari ${f.poin_maks}`));
                badan.append(tr);
            });
            byId('catatan-waspada').textContent = `${d.catatan.join(' ')} ${d.disclaimer}`;
            byId('tanda-contoh-waspada').hidden = true;
            byId('kesalahan-waspada').hidden = true;
        }

        tampilkanKesalahanWaspada(pesan) {
            byId('kesalahan-waspada').textContent = pesan;
            byId('kesalahan-waspada').hidden = false;
            byId('tanda-contoh-waspada').hidden = false;
        }

        tampilkanKesalahan(pesan) {
            byId('teks-kesalahan').textContent = pesan;
            byId('pesan-kesalahan').hidden = false;
            byId('status').textContent = '';
        }

        async muatData(lokasi) {
            this.lokasiAktif = lokasi;
            window.lokasiCuacaAktif = lokasi;
            const nomor = ++this.permintaanTerakhir;
            const bagian = document.querySelectorAll('.cuaca, .prakiraan, .waspada');
            bagian.forEach((b) => b.classList.add('memuat'));
            byId('status').textContent = 'Memuat data cuaca untuk ' + lokasi.label + '...';
            byId('pesan-kesalahan').hidden = true;

            document.querySelectorAll('[data-lokasi]').forEach((e) => { e.textContent = lokasi.label; });
            this.radarMap.fokusKeLokasi(lokasi.lat, lokasi.lon, lokasi.nama || lokasi.provinsi || lokasi.label);
            if (byId('radar-provinsi-label')) {
                byId('radar-provinsi-label').textContent = lokasi.provinsi || lokasi.label;
            }

            try {
                const [cuaca, prakiraan] = await Promise.all([
                    this.api.getWeather(lokasi.lat, lokasi.lon),
                    this.api.getForecast(lokasi.lat, lokasi.lon),
                ]);

                const [resRisiko, resAqi] = await Promise.allSettled([
                    this.api.getFireRisk(lokasi.lat, lokasi.lon),
                    this.api.getAirQuality(lokasi.lat, lokasi.lon),
                ]);

                if (nomor !== this.permintaanTerakhir) return;

                this.tampilkanCuaca(cuaca);
                this.hourlyChart.render(prakiraan.per_jam, cuaca.kondisi);
                this.tampilkanPerHari(prakiraan.per_hari);
                this.tampilkanParameterLengkap(
                    cuaca,
                    resAqi.status === 'fulfilled' ? resAqi.value : null
                );

                if (resRisiko.status === 'fulfilled') {
                    this.tampilkanKewaspadaan(resRisiko.value);
                    this.perbaruiStatusData(true, 'Cuaca, prakiraan, dan kewaspadaan karhutla dihitung dari data Open-Meteo. Ambang skor masih draf asumsi.');
                } else {
                    this.tampilkanKesalahanWaspada('Kewaspadaan karhutla belum bisa dihitung: ' + resRisiko.reason.message);
                    this.perbaruiStatusData(true, 'Cuaca dan prakiraan berasal dari Open-Meteo. Kewaspadaan karhutla belum tersedia.');
                }
                byId('status').textContent = '';
            } catch (e) {
                if (nomor !== this.permintaanTerakhir) return;
                this.tampilkanKesalahan(
                    e instanceof TypeError
                        ? 'Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.'
                        : e.message
                );
            } finally {
                if (nomor === this.permintaanTerakhir) {
                    bagian.forEach((b) => b.classList.remove('memuat'));
                }
            }
        }

        pilihDariPeta(lat, lon, labelOpsional) {
            const latBulat = Number(lat.toFixed(4));
            const lonBulat = Number(lon.toFixed(4));
            if (!GeoUtils.dalamBatasIndonesia(latBulat, lonBulat)) {
                byId('status').textContent = 'Titik yang dipilih berada di luar batas wilayah Indonesia.';
                return;
            }
            const label = labelOpsional || `Koordinat Peta (${latBulat}, ${lonBulat})`;
            this.muatData({ nama: label, provinsi: 'Indonesia', lat: latBulat, lon: lonBulat, label });
        }

        pasangSidebarMobile() {
            const sidebar = byId('main-sidebar');
            const backdrop = byId('sidebar-backdrop');
            const openBtn = byId('open-sidebar-btn');
            const closeBtn = byId('close-sidebar-btn');

            const buka = () => {
                if (!sidebar || !backdrop) return;
                sidebar.classList.remove('-translate-x-full');
                backdrop.classList.remove('hidden');
                if (openBtn) openBtn.setAttribute('aria-expanded', 'true');
                document.body.classList.add('overflow-hidden', 'lg:overflow-auto');
            };
            const tutup = () => {
                if (!sidebar || !backdrop) return;
                sidebar.classList.add('-translate-x-full');
                backdrop.classList.add('hidden');
                if (openBtn) openBtn.setAttribute('aria-expanded', 'false');
                document.body.classList.remove('overflow-hidden', 'lg:overflow-auto');
            };

            if (openBtn) openBtn.addEventListener('click', buka);
            if (closeBtn) closeBtn.addEventListener('click', tutup);
            if (backdrop) backdrop.addEventListener('click', tutup);
            if (sidebar) {
                sidebar.querySelectorAll('nav a, nav button').forEach((item) => {
                    item.addEventListener('click', () => {
                        if (window.innerWidth < 1024) tutup();
                    });
                });
            }
        }

        pasangRadarToggle() {
            const btns = document.querySelectorAll('.radar-toggle-btn');
            btns.forEach((btn) => {
                btn.addEventListener('click', () => {
                    const mode = btn.dataset.radarMode;
                    btns.forEach((b) => {
                        const aktif = b === btn;
                        b.setAttribute('aria-pressed', String(aktif));
                        b.classList.toggle('radar-toggle-aktif', aktif);
                    });
                    this.radarMap.setMode(mode);
                    window.dispatchEvent(new CustomEvent('radar:mode-change', { detail: { mode } }));
                });
            });
        }

        pasangPencarianLokasi() {
            const inputCari = byId('cari-lokasi');
            const daftarSaran = byId('hasil-cari-lokasi');
            if (!inputCari || !daftarSaran) return;

            inputCari.addEventListener('input', () => {
                clearTimeout(this.timerCari);
                const kueri = inputCari.value.trim();
                if (kueri.length < 2) {
                    daftarSaran.hidden = true;
                    daftarSaran.replaceChildren();
                    return;
                }
                this.timerCari = setTimeout(async () => {
                    try {
                        const hasil = await this.api.cariLokasi(kueri);
                        daftarSaran.replaceChildren();
                        if (!hasil || hasil.length === 0) {
                            daftarSaran.append(GeoUtils.buatEl('li', 'saran-kosong', 'Lokasi tidak ditemukan di Indonesia.'));
                            daftarSaran.hidden = false;
                            return;
                        }
                        hasil.forEach((item) => {
                            const li = GeoUtils.buatEl('li');
                            const btn = GeoUtils.buatEl('button', 'tombol-saran', item.label);
                            btn.type = 'button';
                            btn.addEventListener('click', () => {
                                inputCari.value = item.label;
                                daftarSaran.hidden = true;
                                this.muatData(item);
                            });
                            li.append(btn);
                            daftarSaran.append(li);
                        });
                        daftarSaran.hidden = false;
                    } catch {
                        daftarSaran.hidden = true;
                    }
                }, 300);
            });

            document.addEventListener('click', (e) => {
                if (!e.target.closest('.kotak-cari-lokasi')) daftarSaran.hidden = true;
            });
        }

        async mulai() {
            this.pasangSidebarMobile();
            this.pasangRadarToggle();
            const btnAktif = document.querySelector('.radar-toggle-btn[aria-pressed="true"]');
            const modeAwal = btnAktif ? btnAktif.dataset.radarMode : 'radar';
            this.radarMap.siapkanPeta(modeAwal);
            this.pasangPencarianLokasi();

            if (byId('btn-jam-kiri')) byId('btn-jam-kiri').addEventListener('click', () => this.hourlyChart.geser(-252));
            if (byId('btn-jam-kanan')) byId('btn-jam-kanan').addEventListener('click', () => this.hourlyChart.geser(252));
            if (byId('btn-buka-simulasi')) {
                byId('btn-buka-simulasi').addEventListener('click', () => this.simulator.bukaDanSinkronkan(byId('badan-faktor')));
            }

            // Render grafik awal sebelum API selesai
            this.solarWave.render(null, null, null);
            this.themeManager.terapkan(byId('kondisi')?.textContent || '', null);

            let dariServer = [];
            try {
                dariServer = await this.api.getLokasiProvinsi();
            } catch {
                dariServer = [];
            }

            const sumber = dariServer.length > 0 ? dariServer : [LOKASI_BAWAAN];
            // Dropdown hanya menampilkan nama provinsi saja
            this.daftarProvinsi = sumber.map((p) => ({
                ...p,
                label: p.provinsi,
            }));

            const pilih = byId('pilih-lokasi');
            pilih.replaceChildren();
            let idxDefault = 0;
            this.daftarProvinsi.forEach((p, i) => {
                const opsi = GeoUtils.buatEl('option', '', p.provinsi);
                opsi.value = String(i);
                pilih.append(opsi);
                if (p.id === 'kalimantan-tengah' || p.provinsi === 'Kalimantan Tengah') {
                    idxDefault = i;
                }
            });
            pilih.value = String(idxDefault);
            pilih.addEventListener('change', () => {
                const dipilih = this.daftarProvinsi[Number(pilih.value)];
                if (dipilih) this.muatData(dipilih);
            });

            if (byId('coba-lagi')) {
                byId('coba-lagi').addEventListener('click', () => {
                    if (this.lokasiAktif) this.muatData(this.lokasiAktif);
                });
            }

            if (byId('btn-lokasi-gps')) {
                byId('btn-lokasi-gps').addEventListener('click', () => {
                    if (!navigator.geolocation) {
                        byId('status').textContent = 'Browser Anda tidak mendukung geolokasi.';
                        return;
                    }
                    byId('status').textContent = 'Mengambil koordinat perangkat...';
                    navigator.geolocation.getCurrentPosition(
                        (pos) => this.pilihDariPeta(
                            pos.coords.latitude,
                            pos.coords.longitude,
                            `Lokasi Perangkat (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`
                        ),
                        () => { byId('status').textContent = 'Izin lokasi ditolak atau gagal diambil.'; }
                    );
                });
            }

            await this.muatData(this.daftarProvinsi[idxDefault]);
        }
    }

    const dashboard = new WeatherDashboard(new WeatherApiClient());
    window.weatherDashboard = dashboard;
    window.pilihLokasiDariPeta = (lat, lon, label) => dashboard.pilihDariPeta(lat, lon, label);
    dashboard.mulai();
})();