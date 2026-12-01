// laporan.js - Modul Laporan Warga (P5) menggunakan Supabase & Leaflet.
// Ganti dua konstanta berikut dengan Project URL dan anon public key proyek Supabase Anda.
const SUPABASE_URL = 'https://weyzykglmttwckivwbab.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_QRkwNuJThigZFVvATasPLA_fGSgIiRR';

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const el = (id) => document.getElementById(id);

let sesiPengguna = null;
let profilPengguna = null;
let petaUtama = null;
let lapisanMarkerUtama = null;
let petaPin = null;
let markerPin = null;
let koordinatPin = { lat: -2.21, lon: 113.92 };
let alamatPin = '';
let timerGeocode = null;
let lapisanHotspot = null;

// ---------- 1. Alat Bantu & Kompresi Foto (Hapus EXIF + < 500 KB, NFR-11) ----------
function buatEl(tag, kelas, teks) {
    const node = document.createElement(tag);
    if (kelas) node.className = kelas;
    if (teks !== undefined) node.textContent = teks;
    return node;
}

function formatWaktu(iso) {
    return new Date(iso).toLocaleString('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'short',
    });
}

function urlFotoPublik(pathStorage) {
    const { data } = sb.storage.from('foto-laporan').getPublicUrl(pathStorage);
    return data.publicUrl;
}

function validasiKoordinatIndonesia(lat, lon) {
    return Number.isFinite(lat) && Number.isFinite(lon)
        && lat >= -11.5 && lat <= 6.5
        && lon >= 94.0 && lon <= 141.5;
}

/**
 * Menggambar ulang gambar ke <canvas> sehingga seluruh metadata EXIF/GPS otomatis terhapus,
 * dan menekan ukuran file hingga di bawah 500 KB (target <= 480 KB).
 */
async function kompresDanHapusExif(file) {
    const tipeValid = ['image/jpeg', 'image/png', 'image/webp'];
    if (!tipeValid.includes(file.type)) {
        throw new Error('Format berkas harus JPG, PNG, atau WebP.');
    }
    if (file.size > 5 * 1024 * 1024) {
        throw new Error('Ukuran tiap foto maksimal 5 MB sebelum kompresi.');
    }

    const bitmap = await createImageBitmap(file);
    const sisiMaks = 1280;
    let lebar = bitmap.width;
    let tinggi = bitmap.height;
    if (lebar > sisiMaks || tinggi > sisiMaks) {
        const rasio = Math.min(sisiMaks / lebar, sisiMaks / tinggi);
        lebar = Math.round(lebar * rasio);
        tinggi = Math.round(tinggi * rasio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = lebar;
    canvas.height = tinggi;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, lebar, tinggi);
    bitmap.close();

    let kualitas = 0.82;
    let blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', kualitas));
    while (blob && blob.size > 480 * 1024 && kualitas > 0.3) {
        kualitas -= 0.12;
        blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', kualitas));
    }

    if (!blob || blob.size >= 500 * 1024) {
        throw new Error('Foto gagal dikompresi di bawah 500 KB. Gunakan foto lain.');
    }
    return blob;
}

// ---------- 2. Inisialisasi Peta Leaflet ----------
function siapkanPetaUtama() {
    if (petaUtama || !window.L) return;
    petaUtama = L.map('peta-utama').setView([-2.5, 118.0], 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '&copy; OpenStreetMap contributors',
    }).addTo(petaUtama);
    lapisanHotspot = L.layerGroup().addTo(petaUtama);
    lapisanMarkerUtama = L.layerGroup().addTo(petaUtama);

    petaUtama.on('click', (e) => {
        if (typeof window.pilihLokasiDariPeta === 'function') {
            window.pilihLokasiDariPeta(e.latlng.lat, e.latlng.lng);
            L.popup()
                .setLatLng(e.latlng)
                .setContent(`Memuat cuaca & risiko karhutla di:<br><strong>${e.latlng.lat.toFixed(4)}, ${e.latlng.lng.toFixed(4)}</strong>`)
                .openOn(petaUtama);
        }
    });
}

function siapkanPetaPin() {
    if (!window.L) return;
    if (!petaPin) {
        petaPin = L.map('peta-pin').setView([koordinatPin.lat, koordinatPin.lon], 11);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 18,
            attribution: '&copy; OpenStreetMap contributors',
        }).addTo(petaPin);

        markerPin = L.marker([koordinatPin.lat, koordinatPin.lon], { draggable: true }).addTo(petaPin);
        markerPin.on('dragend', () => {
            const pos = markerPin.getLatLng();
            perbaruiPin(pos.lat, pos.lng);
        });
        petaPin.on('click', (e) => perbaruiPin(e.latlng.lat, e.latlng.lng));
    }
    setTimeout(() => petaPin.invalidateSize(), 150);
}

function perbaruiPin(lat, lon) {
    koordinatPin = { lat: Number(lat.toFixed(5)), lon: Number(lon.toFixed(5)) };
    alamatPin = '';
    if (markerPin) markerPin.setLatLng([koordinatPin.lat, koordinatPin.lon]);
    if (petaPin) petaPin.panTo([koordinatPin.lat, koordinatPin.lon]);

    const teksEl = el('teks-koordinat');
    teksEl.textContent = `Koordinat: ${koordinatPin.lat}, ${koordinatPin.lon} — Memuat nama wilayah...`;

    clearTimeout(timerGeocode);
    timerGeocode = setTimeout(async () => {
        try {
            const res = await fetch(`/api/reverse-geocode?lat=${koordinatPin.lat}&lon=${koordinatPin.lon}`);
            const data = await res.json();
            if (res.ok && data.alamat) {
                alamatPin = data.alamat;
                teksEl.textContent = `Koordinat: ${koordinatPin.lat}, ${koordinatPin.lon} (${alamatPin})`;
            } else {
                teksEl.textContent = `Koordinat terpilih: ${koordinatPin.lat}, ${koordinatPin.lon}`;
            }
        } catch {
            teksEl.textContent = `Koordinat terpilih: ${koordinatPin.lat}, ${koordinatPin.lon}`;
        }
    }, 350);
}

// ---------- 2b. Memuat Titik Hotspot NASA FIRMS (UC-04) ----------
async function muatHotspotPeta() {
    siapkanPetaUtama();
    const statusEl = el('status-hotspot');
    if (!statusEl) return;

    try {
        const respons = await fetch('/api/hotspots');
        const data = await respons.json();
        if (!respons.ok) throw new Error(data.error || 'Data hotspot gagal dimuat.');

        if (lapisanHotspot) lapisanHotspot.clearLayers();

        if (!data.aktif) {
            statusEl.textContent = 'Lapisan hotspot belum aktif (API key NASA FIRMS belum diatur).';
            return;
        }

        if (!data.titik || data.titik.length === 0) {
            statusEl.textContent = 'Tidak terdeteksi titik hotspot di Indonesia dalam 24 jam terakhir (Sumber: NASA FIRMS).';
            return;
        }

        data.titik.forEach((titik) => {
            const tinggi = titik.kepercayaan_kode === 'h';
            const lingkaran = L.circleMarker([titik.lat, titik.lon], {
                radius: tinggi ? 7 : 5,
                color: tinggi ? '#7a1f1b' : '#9c4b00',
                fillColor: tinggi ? '#c92a2a' : '#e67700',
                fillOpacity: 0.85,
                weight: 1.5,
            });

            const popup = buatEl('div');
            popup.append(
                buatEl('strong', '', 'Titik Hotspot Satelit (NASA FIRMS)'),
                buatEl('br'),
                document.createTextNode(`Koordinat: ${titik.lat}, ${titik.lon}`),
                buatEl('br'),
                document.createTextNode(`Waktu deteksi: ${titik.waktu}`),
                buatEl('br'),
                document.createTextNode(`Tingkat kepercayaan: ${titik.kepercayaan}`),
                buatEl('br'),
                document.createTextNode(`Daya radiasi (FRP): ${titik.frp !== null ? titik.frp + ' MW' : '-'}`)
            );
            lingkaran.bindPopup(popup);
            if (lapisanHotspot) lingkaran.addTo(lapisanHotspot);
        });

        const jamAmbil = new Date(data.diperbarui).toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
        });
        statusEl.textContent = `Ditemukan ${data.jumlah} titik hotspot di Indonesia (24 jam terakhir). Diperbarui pukul ${jamAmbil}. Sumber: NASA FIRMS.`;
    } catch (err) {
        statusEl.textContent = 'Data hotspot NASA FIRMS sementara tidak dapat dimuat.';
    }
}

// ---------- 3. Autentikasi & Tampilan Peran (UC-07) ----------
async function muatSesi() {
    await muatHotspotPeta();
    const { data: { session } } = await sb.auth.getSession();
    sesiPengguna = session;
    profilPengguna = null;

    if (sesiPengguna) {
        const { data } = await sb
            .from('profiles')
            .select('nama_tampilan, peran')
            .eq('id', sesiPengguna.user.id)
            .single();
        profilPengguna = data;
    }

    const sudahMasuk = Boolean(sesiPengguna && profilPengguna);
    const adalahAdmin = sudahMasuk && profilPengguna.peran === 'admin';

    el('btn-buka-masuk').hidden = sudahMasuk;
    el('btn-keluar').hidden = !sudahMasuk;
    el('btn-riwayat').hidden = !sudahMasuk;
    el('btn-moderasi').hidden = !adalahAdmin;
    el('panel-riwayat').hidden = !sudahMasuk;
    el('panel-moderasi').hidden = !adalahAdmin;

    const infoPengguna = el('info-pengguna');
    if (infoPengguna) {
        infoPengguna.hidden = !sudahMasuk;
        if (sudahMasuk) {
            const labelPeran = adalahAdmin ? 'Admin' : 'Pelapor';
            infoPengguna.textContent = `${profilPengguna.nama_tampilan} (${labelPeran})`;
        }
    }

    await muatLaporanPublik();
    if (sudahMasuk) await muatRiwayatSaya();
    if (adalahAdmin) await muatModerasiAdmin();
}

// ---------- 4. Memuat Laporan Publik, Riwayat, & Moderasi ----------
function buatKartuLaporan(item, mode) {
    const artikel = buatEl('article', 'kartu-laporan');
    const fotoPertama = item.foto_laporan && item.foto_laporan[0];

    if (fotoPertama) {
        const img = buatEl('img');
        img.src = urlFotoPublik(fotoPertama.path_storage);
        img.alt = 'Foto bukti laporan kebakaran';
        img.loading = 'lazy';
        artikel.append(img);
    } else {
        artikel.append(buatEl('div', 'foto-contoh', item.is_demo ? 'Foto contoh' : 'Tanpa foto'));
    }

    const isi = buatEl('div', 'isi-laporan');
    const barisLencana = buatEl('div', 'lencana-baris');

    if (item.is_demo) {
        barisLencana.append(buatEl('span', 'tanda-contoh', 'CONTOH / DEMO'));
    }
    const statusTeks = item.status === 'terverifikasi'
        ? 'Terverifikasi (belum dikonfirmasi petugas)'
        : item.status.toUpperCase();
    const lencanaStatus = buatEl('span', 'lencana-status', statusTeks);
    lencanaStatus.dataset.status = item.status;
    barisLencana.append(lencanaStatus);
    isi.append(barisLencana);

    isi.append(buatEl('p', '', item.deskripsi));

    const infoMeta = [];
    if (item.lokasi_nama) infoMeta.push(item.lokasi_nama);
    if (item.nama_pelapor) infoMeta.push(`Pelapor: ${item.nama_pelapor}`);
    infoMeta.push(`Koordinat: ${item.latitude.toFixed(4)}, ${item.longitude.toFixed(4)}`);
    infoMeta.push(`Kejadian: ${formatWaktu(item.waktu_kejadian)}`);
    isi.append(buatEl('p', 'meta', infoMeta.join(' • ')));

    if (mode === 'riwayat' && item.status === 'ditolak' && item.alasan_penolakan) {
        isi.append(buatEl('p', 'pesan-kesalahan', `Alasan penolakan: ${item.alasan_penolakan}`));
    }

    const aksi = buatEl('div', 'aksi-kartu');
    const btnDetail = buatEl('button', 'tombol-sekunder tombol-mini', 'Lihat detail');
    btnDetail.type = 'button';
    btnDetail.addEventListener('click', () => bukaDetailLaporan(item));
    aksi.append(btnDetail);

    if (mode === 'riwayat') {
        const btnHapus = buatEl('button', 'tombol-sekunder tombol-mini tombol-bahaya', 'Hapus laporan');
        btnHapus.type = 'button';
        btnHapus.addEventListener('click', () => hapusLaporanSendiri(item));
        aksi.append(btnHapus);
    }

    if (mode === 'moderasi') {
        if (item.status === 'menunggu') {
            const btnSetujui = buatEl('button', 'tombol tombol-utama tombol-mini', 'Setujui');
            btnSetujui.type = 'button';
            btnSetujui.addEventListener('click', () => prosesModerasi(item.id, 'terverifikasi', null));

            const btnTolak = buatEl('button', 'tombol-sekunder tombol-mini tombol-bahaya', 'Tolak');
            btnTolak.type = 'button';
            btnTolak.addEventListener('click', () => {
                const alasan = window.prompt('Masukkan alasan penolakan laporan:');
                if (alasan && alasan.trim().length >= 5) {
                    prosesModerasi(item.id, 'ditolak', alasan.trim());
                } else if (alasan !== null) {
                    alert('Alasan penolakan minimal 5 karakter.');
                }
            });
            aksi.append(btnSetujui, btnTolak);
        } else if (item.status === 'terverifikasi') {
            const btnSelesai = buatEl('button', 'tombol-sekunder tombol-mini', 'Tandai selesai');
            btnSelesai.type = 'button';
            btnSelesai.addEventListener('click', () => prosesModerasi(item.id, 'selesai', null));
            aksi.append(btnSelesai);
        }
    }

    isi.append(aksi);
    artikel.append(isi);
    return artikel;
}

async function muatLaporanPublik() {
    siapkanPetaUtama();
    const wadah = el('daftar-laporan');
    el('status-laporan').textContent = 'Memuat laporan warga...';

    const { data, error } = await sb
        .from('laporan')
        .select('id, latitude, longitude, lokasi_nama, nama_pelapor, deskripsi, waktu_kejadian, status, is_demo, foto_laporan(path_storage)')
        .eq('status', 'terverifikasi')
        .order('dibuat_pada', { ascending: false })
        .limit(20);

    if (error) {
        el('status-laporan').textContent = `Gagal memuat laporan warga: ${error.message}`;
        return;
    }

    wadah.replaceChildren();
    if (lapisanMarkerUtama) lapisanMarkerUtama.clearLayers();

    if (!data || data.length === 0) {
        el('status-laporan').textContent = 'Belum ada laporan terverifikasi saat ini.';
        return;
    }

    el('status-laporan').textContent = '';
    data.forEach((item) => {
        wadah.append(buatKartuLaporan(item, 'publik'));
        if (lapisanMarkerUtama) {
            const labelContoh = item.is_demo ? '[CONTOH] ' : '';
            const popup = buatEl('div');
            popup.append(
                buatEl('strong', '', `${labelContoh}Laporan Warga`),
                buatEl('br'),
                document.createTextNode(item.deskripsi)
            );
            if (item.lokasi_nama) {
                popup.append(buatEl('br'), buatEl('small', '', `Wilayah: ${item.lokasi_nama}`));
            }
            if (item.nama_pelapor) {
                popup.append(buatEl('br'), buatEl('small', '', `Pelapor: ${item.nama_pelapor}`));
            }
            L.marker([item.latitude, item.longitude]).bindPopup(popup).addTo(lapisanMarkerUtama);
        }
    });
}

async function muatRiwayatSaya() {
    const wadah = el('daftar-riwayat');
    const { data, error } = await sb
        .from('laporan')
        .select('id, latitude, longitude, lokasi_nama, nama_pelapor, deskripsi, waktu_kejadian, status, alasan_penolakan, is_demo, foto_laporan(path_storage)')
        .eq('pelapor_id', sesiPengguna.user.id)
        .order('dibuat_pada', { ascending: false });

    wadah.replaceChildren();
    if (error || !data || data.length === 0) {
        wadah.append(buatEl('p', 'meta', 'Anda belum memiliki riwayat laporan.'));
        return;
    }
    data.forEach((item) => wadah.append(buatKartuLaporan(item, 'riwayat')));
}

async function muatModerasiAdmin() {
    const wadah = el('daftar-moderasi');
    const { data, error } = await sb
        .from('laporan')
        .select('id, latitude, longitude, lokasi_nama, nama_pelapor, deskripsi, waktu_kejadian, status, is_demo, foto_laporan(path_storage)')
        .in('status', ['menunggu', 'terverifikasi'])
        .order('dibuat_pada', { ascending: false });

    wadah.replaceChildren();
    if (error || !data || data.length === 0) {
        wadah.append(buatEl('p', 'meta', 'Tidak ada laporan yang menunggu moderasi.'));
        return;
    }
    data.forEach((item) => wadah.append(buatKartuLaporan(item, 'moderasi')));
}

// ---------- 5. Aksi Pengguna & Admin ----------
function bukaDetailLaporan(item) {
    const isi = el('isi-detail');
    isi.replaceChildren();

    if (item.is_demo) {
        isi.append(buatEl('p', 'tanda-contoh', 'CONTOH / DEMO — Data simulasi'));
    }
    isi.append(buatEl('p', 'banner-darurat', 'Status: Belum dikonfirmasi petugas resmi.'));

    if (item.foto_laporan && item.foto_laporan.length > 0) {
        const galeri = buatEl('div', 'galeri-detail');
        item.foto_laporan.forEach((f) => {
            const img = buatEl('img');
            img.src = urlFotoPublik(f.path_storage);
            img.alt = 'Foto bukti laporan';
            galeri.append(img);
        });
        isi.append(galeri);
    }

    isi.append(buatEl('p', '', item.deskripsi));
    if (item.nama_pelapor) {
        isi.append(buatEl('p', 'meta', `Dilaporkan oleh: ${item.nama_pelapor}`));
    }
    if (item.lokasi_nama) {
        isi.append(buatEl('p', 'meta', `Wilayah: ${item.lokasi_nama}`));
    }
    isi.append(buatEl('p', 'meta', `Koordinat: ${item.latitude}, ${item.longitude}`));
    isi.append(buatEl('p', 'meta', `Waktu kejadian: ${formatWaktu(item.waktu_kejadian)}`));
    el('modal-detail').showModal();
}

async function prosesModerasi(laporanId, statusBaru, alasanPenolakan) {
    const { error } = await sb
        .from('laporan')
        .update({
            status: statusBaru,
            alasan_penolakan: alasanPenolakan,
            diverifikasi_oleh: sesiPengguna.user.id,
        })
        .eq('id', laporanId);

    if (error) {
        alert('Gagal memperbarui status laporan: ' + error.message);
        return;
    }
    await muatLaporanPublik();
    await muatModerasiAdmin();
}

async function hapusLaporanSendiri(item) {
    if (!window.confirm('Yakin ingin menghapus laporan ini?')) return;
    if (item.foto_laporan && item.foto_laporan.length > 0) {
        const paths = item.foto_laporan.map((f) => f.path_storage);
        await sb.storage.from('foto-laporan').remove(paths);
    }
    const { error } = await sb.from('laporan').delete().eq('id', item.id);
    if (error) {
        alert('Gagal menghapus laporan: ' + error.message);
        return;
    }

    await muatLaporanPublik();
    await muatRiwayatSaya();
}

// ---------- 6. Event Listener Form & Tombol ----------
function pasangEvent() {
    document.querySelectorAll('[data-tutup]').forEach((btn) => {
        btn.addEventListener('click', () => el(btn.dataset.tutup).close());
    });

    el('btn-buka-masuk').addEventListener('click', () => {
        el('galat-masuk').hidden = true;
        el('modal-masuk').showModal();
    });

    el('btn-buka-lapor').addEventListener('click', () => {
        if (!sesiPengguna) {
            el('galat-masuk').textContent = 'Silakan masuk terlebih dahulu untuk membuat laporan kebakaran.';
            el('galat-masuk').hidden = false;
            el('modal-masuk').showModal();
            return;
        }
        el('galat-lapor').hidden = true;
        const infoPelaporForm = el('info-pelapor-form');
        if (infoPelaporForm && profilPengguna) {
            infoPelaporForm.textContent = `Pelapor: ${profilPengguna.nama_tampilan}`;
        }
        // Isi waktu bawaan sekarang dalam format input datetime-local
        const kini = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 16);
        el('input-waktu').value = kini;
        el('input-waktu').max = kini;
        el('modal-lapor').showModal();
        siapkanPetaPin();
        perbaruiPin(koordinatPin.lat, koordinatPin.lon);
    });

    el('btn-riwayat').addEventListener('click', () => {
        el('panel-riwayat').scrollIntoView({ behavior: 'smooth' });
    });

    el('btn-moderasi').addEventListener('click', () => {
        el('panel-moderasi').scrollIntoView({ behavior: 'smooth' });
    });

    el('btn-keluar').addEventListener('click', async () => {
        await sb.auth.signOut();
        await muatSesi();
    });

    el('btn-lokasi-saya').addEventListener('click', () => {
        if (!navigator.geolocation) {
            alert('Browser Anda tidak mendukung geolokasi perangkat.');
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (pos) => perbaruiPin(pos.coords.latitude, pos.coords.longitude),
            () => alert('Gagal mengambil lokasi perangkat. Silakan geser pin pada peta secara manual.')
        );
    });

    el('form-masuk').addEventListener('submit', async (e) => {
        e.preventDefault();
        el('galat-masuk').hidden = true;
        const btn = el('btn-submit-masuk');
        btn.disabled = true;

        const { error } = await sb.auth.signInWithPassword({
            email: el('input-email').value.trim(),
            password: el('input-sandi').value,
        });

        btn.disabled = false;
        if (error) {
            el('galat-masuk').textContent = 'Email atau kata sandi salah.';
            el('galat-masuk').hidden = false;
            return;
        }
        el('form-masuk').reset();
        el('modal-masuk').close();
        await muatSesi();
    });

    el('form-lapor').addEventListener('submit', async (e) => {
        e.preventDefault();
        const galat = el('galat-lapor');
        galat.hidden = true;
        const btn = el('btn-submit-lapor');
        btn.disabled = true;
        btn.textContent = 'Mengompresi & mengirim...';

        try {
            const berkasFoto = Array.from(el('input-foto').files || []);
            if (berkasFoto.length < 1 || berkasFoto.length > 3) {
                throw new Error('Unggah minimal 1 dan maksimal 3 foto bukti.');
            }
            if (!validasiKoordinatIndonesia(koordinatPin.lat, koordinatPin.lon)) {
                throw new Error('Pin lokasi harus berada di dalam wilayah Indonesia.');
            }

            const [bagianTanggal, bagianJam] = (el('input-waktu').value || '').split('T');
            if (!bagianTanggal || !bagianJam) {
                throw new Error('Waktu kejadian wajib diisi.');
            }
            const [tahun, bulan, hari] = bagianTanggal.split('-').map(Number);
            const [jam, menit] = bagianJam.split(':').map(Number);
            const waktuKejadian = new Date(tahun, bulan - 1, hari, jam, menit);

            const selisihJam = (Date.now() - waktuKejadian.getTime()) / (1000 * 60 * 60);
            if (Number.isNaN(waktuKejadian.getTime())) {
                throw new Error('Format waktu kejadian tidak valid.');
            }
            if (selisihJam < -0.1) {
                throw new Error('Waktu kejadian tidak boleh di masa depan.');
            }
            if (selisihJam > 24) {
                throw new Error('Waktu kejadian maksimal 24 jam ke belakang dari sekarang.');
            }

            const deskripsi = el('input-deskripsi').value.trim();
            if (deskripsi.length < 10 || deskripsi.length > 300) {
                throw new Error('Deskripsi harus terdiri dari 10 hingga 300 karakter.');
            }

            // 1. Kompres semua foto & hapus EXIF terlebih dahulu sebelum simpan ke DB
            const hasilKompres = [];
            for (const f of berkasFoto) {
                hasilKompres.push(await kompresDanHapusExif(f));
            }

            // 2. Simpan baris laporan dengan status 'menunggu'
            const namaPelapor = (profilPengguna && profilPengguna.nama_tampilan) || 'Warga';

            const { data: laporanBaru, error: errLaporan } = await sb
                .from('laporan')
                .insert({
                    pelapor_id: sesiPengguna.user.id,
                    nama_pelapor: namaPelapor,
                    latitude: koordinatPin.lat,
                    longitude: koordinatPin.lon,
                    lokasi_nama: alamatPin || null,
                    deskripsi: deskripsi,
                    waktu_kejadian: waktuKejadian.toISOString(),
                    status: 'menunggu',
                })
                .select('id')
                .single();

            if (errLaporan) throw new Error(errLaporan.message);

            // 3. Unggah tiap foto ke Storage & catat di tabel foto_laporan
            for (let idx = 0; idx < hasilKompres.length; idx++) {
                const blob = hasilKompres[idx];
                const namaPath = `${sesiPengguna.user.id}/${laporanBaru.id}-${idx + 1}.jpg`;
                const { error: errUpload } = await sb.storage
                    .from('foto-laporan')
                    .upload(namaPath, blob, { contentType: 'image/jpeg' });

                if (errUpload) throw new Error('Gagal mengunggah foto: ' + errUpload.message);

                const ukuranKb = Math.max(1, Math.round(blob.size / 1024));
                const { error: errFoto } = await sb.from('foto_laporan').insert({
                    laporan_id: laporanBaru.id,
                    path_storage: namaPath,
                    ukuran_kb: ukuranKb,
                });
                if (errFoto) throw new Error(errFoto.message);
            }

            el('form-lapor').reset();
            el('modal-lapor').close();
            alert('Laporan berhasil dikirim dan berstatus Menunggu verifikasi admin.');
            await muatRiwayatSaya();
            if (profilPengguna && profilPengguna.peran === 'admin') {
                await muatModerasiAdmin();
            }
        } catch (err) {
            galat.textContent = err.message;
            galat.hidden = false;
        } finally {
            btn.disabled = false;
            btn.textContent = 'Kirim laporan';
        }
    });
}

pasangEvent();
muatSesi();