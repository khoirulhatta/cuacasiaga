// main.js - Mengambil data cuaca & kewaspadaan karhutla untuk seluruh wilayah Indonesia.

const LOKASI_BAWAAN = { nama: 'Palangka Raya', provinsi: 'Kalimantan Tengah', lat: -2.21, lon: 113.92 };
const KOTA_NUSANTARA = [
    { nama: 'Palangka Raya', provinsi: 'Kalimantan Tengah', lat: -2.21, lon: 113.92 },
    { nama: 'Pontianak', provinsi: 'Kalimantan Barat', lat: -0.02, lon: 109.34 },
    { nama: 'Banjarmasin', provinsi: 'Kalimantan Selatan', lat: -3.32, lon: 114.59 },
    { nama: 'Samarinda', provinsi: 'Kalimantan Timur', lat: -0.50, lon: 117.15 },
    { nama: 'Balikpapan', provinsi: 'Kalimantan Timur', lat: -1.27, lon: 116.83 },
    { nama: 'Banda Aceh', provinsi: 'Aceh', lat: 5.55, lon: 95.32 },
    { nama: 'Medan', provinsi: 'Sumatera Utara', lat: 3.59, lon: 98.67 },
    { nama: 'Pekanbaru', provinsi: 'Riau', lat: 0.51, lon: 101.45 },
    { nama: 'Jambi', provinsi: 'Jambi', lat: -1.61, lon: 103.61 },
    { nama: 'Palembang', provinsi: 'Sumatera Selatan', lat: -2.99, lon: 104.76 },
    { nama: 'Jakarta Pusat', provinsi: 'DKI Jakarta', lat: -6.18, lon: 106.83 },
    { nama: 'Bandung', provinsi: 'Jawa Barat', lat: -6.92, lon: 107.61 },
    { nama: 'Semarang', provinsi: 'Jawa Tengah', lat: -6.97, lon: 110.42 },
    { nama: 'Surabaya', provinsi: 'Jawa Timur', lat: -7.25, lon: 112.75 },
    { nama: 'Denpasar', provinsi: 'Bali', lat: -8.65, lon: 115.22 },
    { nama: 'Mataram', provinsi: 'Nusa Tenggara Barat', lat: -8.58, lon: 116.12 },
    { nama: 'Kupang', provinsi: 'Nusa Tenggara Timur', lat: -10.17, lon: 123.61 },
    { nama: 'Makassar', provinsi: 'Sulawesi Selatan', lat: -5.14, lon: 119.41 },
    { nama: 'Manado', provinsi: 'Sulawesi Utara', lat: 1.49, lon: 124.84 },
    { nama: 'Ambon', provinsi: 'Maluku', lat: -3.70, lon: 128.18 },
    { nama: 'Jayapura', provinsi: 'Papua', lat: -2.53, lon: 140.72 },
];
const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

const $ = (id) => document.getElementById(id);
let daftarLokasi = [];
let lokasiAktif = null;
let permintaanTerakhir = 0;
let timerCari = null;

// ---------- Alat bantu ----------
async function ambilJSON(url) {
    const respons = await fetch(url);
    let isi = {};
    try { isi = await respons.json(); } catch (e) { /* respons bukan JSON */ }
    if (!respons.ok) throw new Error(isi.error || 'Terjadi kesalahan saat memuat data.');
    return isi;
}

function angka(n, satuan = '') {
    return (n === null || n === undefined) ? '-' : Math.round(n) + satuan;
}

function buat(tag, kelas, teks) {
    const el = document.createElement(tag);
    if (kelas) el.className = kelas;
    if (teks !== undefined) el.textContent = teks;
    return el;
}

function namaHari(tanggal, urutan) {
    if (urutan === 0) return 'Hari ini';
    const [y, m, d] = tanggal.split('-').map(Number);
    return NAMA_HARI[new Date(y, m - 1, d).getDay()];
}

function dalamBatasIndonesia(lat, lon) {
    return Number.isFinite(lat) && Number.isFinite(lon)
        && lat >= -11.5 && lat <= 6.5
        && lon >= 94.0 && lon <= 141.5;
}

// ---------- Menampilkan data ke halaman ----------
function tampilkanCuaca(d) {
    $('suhu').textContent = angka(d.suhu);
    $('kondisi').textContent = d.kondisi;
    $('kelembapan').textContent = angka(d.kelembapan, '%');
    $('angin').textContent = angka(d.angin, ' km/jam');
    $('curah').textContent = (d.curah_hujan === null || d.curah_hujan === undefined) ? '-' : Number(d.curah_hujan.toFixed(1)) + ' mm';
    $('peluang').textContent = angka(d.peluang_hujan, '%');
    const jamCuaca = d.waktu.slice(11, 16);
    const jamAmbil = new Date(d.diperbarui).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    $('meta-cuaca').textContent = 'Cuaca pukul ' + jamCuaca + ' ' + (d.zona_waktu || '') + '. Data diambil pukul ' + jamAmbil +
        (d.dari_cache ? ' (dari cache)' : '') + '. Sumber: Open-Meteo.com.';
}

function tampilkanPerJam(daftar) {
    const ol = $('daftar-jam');
    ol.replaceChildren();
    daftar.forEach(function (j, i) {
        const li = buat('li');
        const batang = buat('span', 'hujan');
        batang.style.setProperty('--p', j.peluang_hujan === null ? 0 : j.peluang_hujan);
        li.append(buat('span', 'j-waktu', i === 0 ? 'Sekarang' : j.waktu.slice(11, 16)),
            buat('span', 'j-suhu', angka(j.suhu, '\u00b0')),
            batang,
            buat('span', 'j-hujan', angka(j.peluang_hujan, '%')));
        ol.append(li);
    });
}

function tampilkanPerHari(daftar) {
    const ul = $('daftar-hari');
    ul.replaceChildren();
    const batas = (n) => Math.min(36, Math.max(22, n));
    daftar.forEach(function (h, i) {
        const li = buat('li');
        const rentang = buat('span', 'rentang');
        const isi = buat('span');
        isi.style.setProperty('--min', batas(h.suhu_min));
        isi.style.setProperty('--maks', batas(h.suhu_maks));
        rentang.append(isi);
        li.append(buat('span', 'h-nama', namaHari(h.tanggal, i)),
            buat('span', 'h-kondisi', h.kondisi),
            rentang,
            buat('span', 'h-suhu', angka(h.suhu_min, '\u00b0') + ' / ' + angka(h.suhu_maks, '\u00b0')),
            buat('span', 'h-hujan', 'Hujan ' + angka(h.peluang_hujan_maks, '%')));
        ul.append(li);
    });
}

function tampilkanKewaspadaan(d) {
    const tingkat = d.kategori.toLowerCase().replace(' ', '-');
    $('kategori').textContent = d.kategori;
    $('kategori').dataset.tingkat = tingkat;
    $('skor-teks').textContent = 'Skor ' + d.skor + ' dari ' + d.skor_maks + ' poin (' + d.persen + '%)';
    $('skala').style.setProperty('--skor', d.persen);
    $('skala').setAttribute('aria-label', 'Skala kewaspadaan: skor ' + d.persen + ' persen, kategori ' + d.kategori);

    const badan = $('badan-faktor');
    badan.replaceChildren();
    d.faktor.forEach(function (f) {
        const tr = buat('tr');
        const nama = buat('th', '', f.nama);
        nama.scope = 'row';
        const nilai = f.satuan === '%' ? f.nilai + '%' : f.nilai + ' ' + f.satuan;
        tr.append(nama, buat('td', '', nilai), buat('td', '', f.poin + ' dari ' + f.poin_maks));
        badan.append(tr);
    });
    $('catatan-waspada').textContent = d.catatan.join(' ') + ' ' + d.disclaimer;
    $('tanda-contoh-waspada').hidden = true;
    $('kesalahan-waspada').hidden = true;
}

function tampilkanKesalahanWaspada(pesan) {
    $('kesalahan-waspada').textContent = pesan;
    $('kesalahan-waspada').hidden = false;
    $('tanda-contoh-waspada').hidden = false;
}

function tampilkanKesalahan(pesan) {
    $('teks-kesalahan').textContent = pesan;
    $('pesan-kesalahan').hidden = false;
    $('status').textContent = '';
}

// ---------- Memuat data satu lokasi ----------
async function muatData(lokasi) {
    lokasiAktif = lokasi;
    window.lokasiCuacaAktif = lokasi;
    const nomor = ++permintaanTerakhir;
    const bagian = document.querySelectorAll('.cuaca, .prakiraan, .waspada');
    bagian.forEach(function (b) { b.classList.add('memuat'); });
    $('status').textContent = 'Memuat data cuaca untuk ' + lokasi.label + '...';
    $('pesan-kesalahan').hidden = true;
    document.querySelectorAll('[data-lokasi]').forEach(function (e) { e.textContent = lokasi.label; });

    const kueri = 'lat=' + lokasi.lat + '&lon=' + lokasi.lon;
    try {
        const cuaca = await ambilJSON('/api/weather?' + kueri);
        const prakiraan = await ambilJSON('/api/forecast?' + kueri);
        let risiko = null, galatRisiko = null;
        try {
            risiko = await ambilJSON('/api/fire-risk?' + kueri);
        } catch (e) {
            galatRisiko = e;
        }
        if (nomor !== permintaanTerakhir) return;
        tampilkanCuaca(cuaca);
        tampilkanPerJam(prakiraan.per_jam);
        tampilkanPerHari(prakiraan.per_hari);
        if (risiko) {
            tampilkanKewaspadaan(risiko);
            $('catatan-isi').textContent = 'Cuaca, prakiraan, dan kewaspadaan karhutla dihitung dari data Open-Meteo. Ambang skor masih draf asumsi.';
        } else {
            tampilkanKesalahanWaspada('Kewaspadaan karhutla belum bisa dihitung: ' + galatRisiko.message);
            $('catatan-isi').textContent = 'Cuaca dan prakiraan berasal dari Open-Meteo. Kewaspadaan karhutla belum tersedia untuk lokasi ini.';
        }
        $('catatan-judul').textContent = 'Data cuaca nyata.';
        $('status').textContent = '';
    } catch (e) {
        if (nomor !== permintaanTerakhir) return;
        tampilkanKesalahan(e instanceof TypeError
            ? 'Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.'
            : e.message);
    } finally {
        if (nomor === permintaanTerakhir) bagian.forEach(function (b) { b.classList.remove('memuat'); });
    }
}

// Dipanggil saat pengguna mengeklik titik di peta Leaflet
window.pilihLokasiDariPeta = function (lat, lon, labelOpsional) {
    const latBulat = Number(lat.toFixed(4));
    const lonBulat = Number(lon.toFixed(4));
    if (!dalamBatasIndonesia(latBulat, lonBulat)) {
        $('status').textContent = 'Titik yang dipilih berada di luar batas wilayah Indonesia.';
        return;
    }
    const label = labelOpsional || `Koordinat Peta (${latBulat}, ${lonBulat})`;
    muatData({ nama: label, provinsi: 'Indonesia', lat: latBulat, lon: lonBulat, label: label });
};

// ---------- Pencarian kota se-Indonesia ----------
function pasangPencarianLokasi() {
    const inputCari = $('cari-lokasi');
    const daftarSaran = $('hasil-cari-lokasi');
    if (!inputCari || !daftarSaran) return;

    inputCari.addEventListener('input', function () {
        clearTimeout(timerCari);
        const kueri = inputCari.value.trim();
        if (kueri.length < 2) {
            daftarSaran.hidden = true;
            daftarSaran.replaceChildren();
            return;
        }
        timerCari = setTimeout(async function () {
            try {
                const hasil = await ambilJSON('/api/cari-lokasi?q=' + encodeURIComponent(kueri));
                daftarSaran.replaceChildren();
                if (!hasil || hasil.length === 0) {
                    const kosong = buat('li', 'saran-kosong', 'Lokasi tidak ditemukan di Indonesia.');
                    daftarSaran.append(kosong);
                    daftarSaran.hidden = false;
                    return;
                }
                hasil.forEach(function (item) {
                    const li = buat('li');
                    const btn = buat('button', 'tombol-saran', item.label);
                    btn.type = 'button';
                    btn.addEventListener('click', function () {
                        inputCari.value = item.label;
                        daftarSaran.hidden = true;
                        muatData(item);
                    });
                    li.append(btn);
                    daftarSaran.append(li);
                });
                daftarSaran.hidden = false;
            } catch (e) {
                daftarSaran.hidden = true;
            }
        }, 300);
    });

    document.addEventListener('click', function (e) {
        if (!e.target.closest('.kotak-cari-lokasi')) {
            daftarSaran.hidden = true;
        }
    });
}

// ---------- Memulai halaman ----------
async function mulai() {
    const pilih = $('pilih-lokasi');
    let dariServer = [];
    try {
        dariServer = await ambilJSON('/api/lokasi');
    } catch (e) {
        dariServer = [];
    }

    const petaNama = new Map();
    [...dariServer, ...KOTA_NUSANTARA].forEach(function (k) {
        if (!petaNama.has(k.nama)) {
            petaNama.set(k.nama, Object.assign({}, k, { label: k.nama + ', ' + k.provinsi }));
        }
    });
    daftarLokasi = Array.from(petaNama.values());
    if (daftarLokasi.length === 0) {
        daftarLokasi = [Object.assign({}, LOKASI_BAWAAN, { label: LOKASI_BAWAAN.nama + ', ' + LOKASI_BAWAAN.provinsi })];
    }

    pilih.replaceChildren();
    daftarLokasi.forEach(function (k, i) {
        const opsi = buat('option', '', k.label);
        opsi.value = i;
        pilih.append(opsi);
    });

    pilih.addEventListener('change', function () {
        const k = daftarLokasi[Number(pilih.value)];
        if (k) muatData(k);
    });

    $('coba-lagi').addEventListener('click', function () {
        if (lokasiAktif) muatData(lokasiAktif);
    });

    const btnGps = $('btn-lokasi-gps');
    if (btnGps) {
        btnGps.addEventListener('click', function () {
            if (!navigator.geolocation) {
                $('status').textContent = 'Browser Anda tidak mendukung geolokasi.';
                return;
            }
            $('status').textContent = 'Mengambil koordinat perangkat...';
            navigator.geolocation.getCurrentPosition(
                function (pos) {
                    window.pilihLokasiDariPeta(
                        pos.coords.latitude,
                        pos.coords.longitude,
                        `Lokasi Perangkat (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`
                    );
                },
                function () {
                    $('status').textContent = 'Izin lokasi ditolak atau gagal diambil.';
                }
            );
        });
    }

    pasangPencarianLokasi();
    muatData(daftarLokasi[0]);
}

mulai();