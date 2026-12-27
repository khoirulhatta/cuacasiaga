// laporan.js - Modul Peta, Hotspot NASA FIRMS & Laporan Warga (OOP ES6)
(function () {
    const { GeoUtils, WeatherApiClient } = window.WG;
    const el = (id) => document.getElementById(id);

    const SUPABASE_URL = 'https://weyzykglmttwckivwbab.supabase.co';
    const SUPABASE_ANON_KEY = 'sb_publishable_QRkwNuJThigZFVvATasPLA_fGSgIiRR';
    const WARNA_AVATAR = ['#0284c7', '#059669', '#0d9488', '#4f46e5', '#d97706', '#dc2626', '#7c3aed'];

    class ImageCompressor {
        constructor(sisiMaks = 1280, batasByte = 480 * 1024) {
            this.sisiMaks = sisiMaks;
            this.batasByte = batasByte;
            this.tipeValid = ['image/jpeg', 'image/png', 'image/webp'];
        }

        async kompresDanHapusExif(file) {
            if (!this.tipeValid.includes(file.type)) {
                throw new Error('Format berkas harus JPG, PNG, atau WebP.');
            }
            if (file.size > 5 * 1024 * 1024) {
                throw new Error('Ukuran tiap foto maksimal 5 MB sebelum kompresi.');
            }

            const bitmap = await createImageBitmap(file);
            let { width: lebar, height: tinggi } = bitmap;
            if (lebar > this.sisiMaks || tinggi > this.sisiMaks) {
                const rasio = Math.min(this.sisiMaks / lebar, this.sisiMaks / tinggi);
                lebar = Math.round(lebar * rasio);
                tinggi = Math.round(tinggi * rasio);
            }

            const canvas = document.createElement('canvas');
            canvas.width = lebar;
            canvas.height = tinggi;
            canvas.getContext('2d').drawImage(bitmap, 0, 0, lebar, tinggi);
            bitmap.close();

            let kualitas = 0.82;
            let blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', kualitas));
            while (blob && blob.size > this.batasByte && kualitas > 0.3) {
                kualitas -= 0.12;
                blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', kualitas));
            }

            if (!blob || blob.size >= 500 * 1024) {
                throw new Error('Foto gagal dikompresi di bawah 500 KB. Gunakan foto lain.');
            }
            return blob;
        }
    }

    class MapController {
        constructor() {
            this.petaUtama = null;
            this.lapisanHotspot = null;
            this.lapisanMarker = null;
            this.petaPin = null;
            this.markerPin = null;
        }

        siapkanPetaUtama(onClickKoordinat) {
            if (this.petaUtama || !window.L) return;
            this.petaUtama = L.map('peta-utama').setView([-2.5, 118.0], 5);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 18,
                attribution: '&copy; OpenStreetMap contributors',
            }).addTo(this.petaUtama);
            this.lapisanHotspot = L.layerGroup().addTo(this.petaUtama);
            this.lapisanMarker = L.layerGroup().addTo(this.petaUtama);

            this.petaUtama.on('click', (e) => {
                if (typeof onClickKoordinat === 'function') {
                    onClickKoordinat(e.latlng.lat, e.latlng.lng);
                    L.popup()
                        .setLatLng(e.latlng)
                        .setContent(`Memuat cuaca & risiko karhutla di:<br><strong>${e.latlng.lat.toFixed(4)}, ${e.latlng.lng.toFixed(4)}</strong>`)
                        .openOn(this.petaUtama);
                }
            });
        }

        siapkanPetaPin(koordinatAwal, onPinBerubah) {
            if (!window.L) return;
            if (!this.petaPin) {
                this.petaPin = L.map('peta-pin').setView([koordinatAwal.lat, koordinatAwal.lon], 11);
                L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                    maxZoom: 18,
                    attribution: '&copy; OpenStreetMap contributors',
                }).addTo(this.petaPin);
                this.markerPin = L.marker([koordinatAwal.lat, koordinatAwal.lon], { draggable: true }).addTo(this.petaPin);
                this.markerPin.on('dragend', () => {
                    const pos = this.markerPin.getLatLng();
                    onPinBerubah(pos.lat, pos.lng);
                });
                this.petaPin.on('click', (e) => onPinBerubah(e.latlng.lat, e.latlng.lng));
            }
            setTimeout(() => this.petaPin.invalidateSize(), 150);
        }

        geserPin(lat, lon) {
            if (this.markerPin) this.markerPin.setLatLng([lat, lon]);
            if (this.petaPin) this.petaPin.panTo([lat, lon]);
        }

        tampilkanHotspot(daftarTitik) {
            if (!this.lapisanHotspot) return;
            this.lapisanHotspot.clearLayers();
            daftarTitik.forEach((titik) => {
                const lingkaran = L.circleMarker([titik.lat, titik.lon], {
                    radius: 6,
                    color: '#7f1d1d',
                    fillColor: '#dc2626',
                    fillOpacity: 0.85,
                    weight: 1.5,
                });
                const popup = GeoUtils.buatEl('div');
                popup.append(
                    GeoUtils.buatEl('strong', '', 'Titik Panas Satelit (NASA FIRMS)'),
                    GeoUtils.buatEl('br'),
                    document.createTextNode(`Satelit: ${titik.satelit || '-'}`),
                    GeoUtils.buatEl('br'),
                    document.createTextNode(`Koordinat: ${titik.lat}, ${titik.lon}`),
                    GeoUtils.buatEl('br'),
                    document.createTextNode(`Waktu deteksi: ${titik.waktu}`),
                    GeoUtils.buatEl('br'),
                    document.createTextNode(`Tingkat kepercayaan: ${titik.kepercayaan}`),
                    GeoUtils.buatEl('br'),
                    document.createTextNode(`Daya radiasi (FRP): ${titik.frp !== null ? titik.frp + ' MW' : '-'}`)
                );
                lingkaran.bindPopup(popup).addTo(this.lapisanHotspot);
            });
        }

        tampilkanMarkerLaporan(daftarLaporan) {
            if (!this.lapisanMarker) return;
            this.lapisanMarker.clearLayers();
            daftarLaporan.forEach((item) => {
                const labelContoh = item.is_demo ? '[CONTOH] ' : '';
                const popup = GeoUtils.buatEl('div');
                popup.append(
                    GeoUtils.buatEl('strong', '', `${labelContoh}Laporan Warga`),
                    GeoUtils.buatEl('br'),
                    document.createTextNode(item.deskripsi)
                );
                if (item.lokasi_nama) {
                    popup.append(GeoUtils.buatEl('br'), GeoUtils.buatEl('small', '', `Wilayah: ${item.lokasi_nama}`));
                }
                if (item.nama_pelapor) {
                    popup.append(GeoUtils.buatEl('br'), GeoUtils.buatEl('small', '', `Pelapor: ${item.nama_pelapor}`));
                }
                L.marker([item.latitude, item.longitude]).bindPopup(popup).addTo(this.lapisanMarker);
            });
        }

        aturVisibilitasLayer(jenis, tampil) {
            if (!this.petaUtama) return;
            const layer = jenis === 'hotspot' ? this.lapisanHotspot : this.lapisanMarker;
            if (!layer) return;
            if (tampil) {
                if (!this.petaUtama.hasLayer(layer)) this.petaUtama.addLayer(layer);
            } else if (this.petaUtama.hasLayer(layer)) {
                this.petaUtama.removeLayer(layer);
            }
        }
    }

    class LaporanService {
        constructor(supabaseClient) {
            this.supabase = supabaseClient;
        }

        urlFotoPublik(pathStorage) {
            const { data } = this.supabase.storage.from('foto-laporan').getPublicUrl(pathStorage);
            return data.publicUrl;
        }

        async ambilSesiDanProfil() {
            if (!this.supabase) return { session: null, profil: null };
            const { data: { session } } = await this.supabase.auth.getSession();
            if (!session) return { session: null, profil: null };
            const { data } = await this.supabase
                .from('profiles')
                .select('nama_tampilan, peran')
                .eq('id', session.user.id)
                .single();
            return { session, profil: data };
        }

        masuk(email, password) {
            if (!this.supabase) {
                return Promise.resolve({
                    data: null,
                    error: { message: 'Library Supabase gagal dimuat.' },
                });
            }
            return this.supabase.auth.signInWithPassword({ email, password });
        }

        keluar() {
            if (!this.supabase) return Promise.resolve({ error: null });
            return this.supabase.auth.signOut();
        }

        ambilLaporanPublik() {
            if (!this.supabase) {
                return Promise.resolve({
                    data: [],
                    error: { message: 'Library Supabase gagal dimuat.' },
                });
            }
            return this.supabase
                .from('laporan')
                .select('id, latitude, longitude, lokasi_nama, nama_pelapor, deskripsi, waktu_kejadian, status, is_demo, foto_laporan(path_storage)')
                .eq('status', 'terverifikasi')
                .order('dibuat_pada', { ascending: false })
                .limit(20);
        }

        ambilRiwayatSaya(userId) {
            return this.supabase
                .from('laporan')
                .select('id, latitude, longitude, lokasi_nama, nama_pelapor, deskripsi, waktu_kejadian, status, alasan_penolakan, is_demo, foto_laporan(path_storage)')
                .eq('pelapor_id', userId)
                .order('dibuat_pada', { ascending: false });
        }

        ambilAntreanModerasi() {
            return this.supabase
                .from('laporan')
                .select('id, latitude, longitude, lokasi_nama, nama_pelapor, deskripsi, waktu_kejadian, status, is_demo, foto_laporan(path_storage)')
                .in('status', ['menunggu', 'terverifikasi'])
                .order('dibuat_pada', { ascending: false });
        }

        async kirimLaporan(payload, blobFotos, userId) {
            const { data: laporanBaru, error: errLaporan } = await this.supabase
                .from('laporan')
                .insert(payload)
                .select('id')
                .single();
            if (errLaporan) throw new Error(errLaporan.message);

            for (let idx = 0; idx < blobFotos.length; idx++) {
                const blob = blobFotos[idx];
                const namaPath = `${userId}/${laporanBaru.id}-${idx + 1}.jpg`;
                const { error: errUpload } = await this.supabase.storage
                    .from('foto-laporan')
                    .upload(namaPath, blob, { contentType: 'image/jpeg' });
                if (errUpload) throw new Error('Gagal mengunggah foto: ' + errUpload.message);

                const ukuranKb = Math.max(1, Math.round(blob.size / 1024));
                const { error: errFoto } = await this.supabase.from('foto_laporan').insert({
                    laporan_id: laporanBaru.id,
                    path_storage: namaPath,
                    ukuran_kb: ukuranKb,
                });
                if (errFoto) throw new Error(errFoto.message);
            }
        }

        moderasi(laporanId, statusBaru, alasanPenolakan, adminId) {
            return this.supabase
                .from('laporan')
                .update({
                    status: statusBaru,
                    alasan_penolakan: alasanPenolakan,
                    diverifikasi_oleh: adminId,
                })
                .eq('id', laporanId);
        }

        async hapusLaporan(item) {
            if (item.foto_laporan && item.foto_laporan.length > 0) {
                const paths = item.foto_laporan.map((f) => f.path_storage);
                await this.supabase.storage.from('foto-laporan').remove(paths);
            }
            return this.supabase.from('laporan').delete().eq('id', item.id);
        }
    }

    class LaporanApp {
        constructor(service, mapCtrl, compressor, api) {
            this.service = service;
            this.mapCtrl = mapCtrl;
            this.compressor = compressor;
            this.api = api;

            this.sesi = null;
            this.profil = null;
            this.koordinatPin = { lat: -2.21, lon: 113.92 };
            this.alamatPin = '';
            this.timerGeocode = null;
            this.urlPratinjau = [];
            this.statusFilterMod = 'semua';
            this.filterPeta = { mode: '24-jam', tanggal: '' };
            this.permintaanHotspotTerakhir = 0;
        }

        ambilInisial(nama) {
            const bagian = (nama || 'WG').trim().split(/\s+/).filter(Boolean);
            if (bagian.length === 0) return 'WG';
            if (bagian.length === 1) return bagian[0].slice(0, 2).toUpperCase();
            return (bagian[0][0] + bagian[bagian.length - 1][0]).toUpperCase();
        }

        warnaDariNama(nama) {
            let hash = 0;
            for (let i = 0; i < nama.length; i++) hash = nama.charCodeAt(i) + ((hash << 5) - hash);
            return WARNA_AVATAR[Math.abs(hash) % WARNA_AVATAR.length];
        }

        sinkronkanProfilSidebar() {
            const infoPengguna = el('info-pengguna');
            const kartuTamu = el('kartu-tamu');
            const profileTrigger = el('profile-trigger');
            const profilePopover = el('profile-popover');
            const sudahMasuk = Boolean(this.sesi && this.profil);

            if (infoPengguna) {
                infoPengguna.hidden = !sudahMasuk;
                infoPengguna.textContent = sudahMasuk
                    ? `${this.profil.nama_tampilan} (${this.profil.peran === 'admin' ? 'Admin' : 'Pelapor'})`
                    : '';
            }
            if (kartuTamu) kartuTamu.hidden = sudahMasuk;
            if (profileTrigger) profileTrigger.hidden = !sudahMasuk;
            if (!sudahMasuk && profilePopover) {
                profilePopover.hidden = true;
                if (profileTrigger) profileTrigger.setAttribute('aria-expanded', 'false');
                return;
            }
            if (sudahMasuk) {
                const nama = this.profil.nama_tampilan;
                const peran = this.profil.peran === 'admin' ? 'Admin' : 'Pelapor';
                if (el('avatar-inisial')) {
                    el('avatar-inisial').textContent = this.ambilInisial(nama);
                    el('avatar-inisial').style.backgroundColor = this.warnaDariNama(nama);
                }
                if (el('profil-nama')) el('profil-nama').textContent = nama;
                if (el('profil-peran')) el('profil-peran').textContent = peran;
                if (el('popover-nama')) el('popover-nama').textContent = nama;
                if (el('popover-peran')) el('popover-peran').textContent = 'Peran: ' + peran;
            }
        }

        perbaruiPin(lat, lon) {
            this.koordinatPin = { lat: Number(lat.toFixed(5)), lon: Number(lon.toFixed(5)) };
            this.alamatPin = '';
            this.mapCtrl.geserPin(this.koordinatPin.lat, this.koordinatPin.lon);

            const teksEl = el('teks-koordinat');
            teksEl.textContent = `Koordinat: ${this.koordinatPin.lat}, ${this.koordinatPin.lon} — Memuat nama wilayah...`;

            clearTimeout(this.timerGeocode);
            this.timerGeocode = setTimeout(async () => {
                try {
                    const data = await this.api.reverseGeocode(this.koordinatPin.lat, this.koordinatPin.lon);
                    if (data && data.alamat) {
                        this.alamatPin = data.alamat;
                        teksEl.textContent = `Koordinat: ${this.koordinatPin.lat}, ${this.koordinatPin.lon} (${this.alamatPin})`;
                    } else {
                        teksEl.textContent = `Koordinat terpilih: ${this.koordinatPin.lat}, ${this.koordinatPin.lon}`;
                    }
                } catch {
                    teksEl.textContent = `Koordinat terpilih: ${this.koordinatPin.lat}, ${this.koordinatPin.lon}`;
                }
            }, 350);
        }

        setAktifFilterPeta(mode, tanggal = '') {
            this.filterPeta = { mode, tanggal };
            document.querySelectorAll('.peta-waktu-btn').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const mode = btn.dataset.petaWaktu;
                    this.setAktifFilterPeta(mode, '');
                    this.muatHotspotPeta(mode, '');
                    window.dispatchEvent(new CustomEvent('peta:filter-change', { detail: { mode, tanggal: '' } }));
                });
            });

            const inputTanggalPeta = el('input-tanggal-peta');
            if (inputTanggalPeta) {
                inputTanggalPeta.max = new Date().toISOString().slice(0, 10);
                inputTanggalPeta.addEventListener('change', () => {
                    const tgl = inputTanggalPeta.value;
                    if (tgl) {
                        this.setAktifFilterPeta('tanggal', tgl);
                        this.muatHotspotPeta('tanggal', tgl);
                        window.dispatchEvent(new CustomEvent('peta:filter-change', { detail: { mode: 'tanggal', tanggal: tgl } }));
                    } else {
                        this.setAktifFilterPeta('24-jam', '');
                        this.muatHotspotPeta('24-jam', '');
                    }
                });
            }
        }

        async muatHotspotPeta(mode = this.filterPeta.mode, tanggal = this.filterPeta.tanggal) {
            this.mapCtrl.siapkanPetaUtama((lat, lon) => {
                if (typeof window.pilihLokasiDariPeta === 'function') {
                    window.pilihLokasiDariPeta(lat, lon);
                }
            });
            const statusEl = el('status-hotspot');
            if (!statusEl) return;

            const nomor = ++this.permintaanHotspotTerakhir;
            statusEl.textContent = 'Memuat data titik panas NASA FIRMS...';

            try {
                const data = await this.api.getHotspots(mode, tanggal);
                if (nomor !== this.permintaanHotspotTerakhir) return;

                if (!data.aktif) {
                    this.mapCtrl.tampilkanHotspot([]);
                    statusEl.textContent = 'Lapisan titik panas belum aktif (API key NASA FIRMS belum diatur).';
                    return;
                }
                if (!data.titik || data.titik.length === 0) {
                    this.mapCtrl.tampilkanHotspot([]);
                    const ketRentang = data.rentang || '24 jam terakhir';
                    statusEl.textContent = `Tidak terdeteksi titik panas di Indonesia untuk periode ${ketRentang} (Sumber: NASA FIRMS).`;
                    return;
                }
                this.mapCtrl.tampilkanHotspot(data.titik);
                const jamAmbil = new Date(data.diperbarui).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                });
                const ketRentang = data.rentang || '24 jam terakhir';
                const ketSumber = data.sumber || 'NASA FIRMS';
                statusEl.textContent = `Ditemukan ${data.jumlah} titik panas di Indonesia (${ketRentang}). Diperbarui pukul ${jamAmbil}. Sumber: ${ketSumber}.`;
            } catch (err) {
                if (nomor !== this.permintaanHotspotTerakhir) return;
                this.mapCtrl.tampilkanHotspot([]);
                statusEl.textContent = err && err.message
                    ? err.message
                    : 'Data titik panas NASA FIRMS sementara tidak dapat dimuat.';
            }
        }

        renderKartuLaporan(item, mode) {
            const artikel = GeoUtils.buatEl('article', 'kartu-laporan');
            const fotoPertama = item.foto_laporan && item.foto_laporan[0];

            if (fotoPertama) {
                const img = GeoUtils.buatEl('img');
                img.src = this.service.urlFotoPublik(fotoPertama.path_storage);
                img.alt = 'Foto bukti laporan kebakaran';
                img.loading = 'lazy';
                artikel.append(img);
            } else {
                artikel.append(GeoUtils.buatEl('div', 'foto-contoh', item.is_demo ? 'Foto contoh' : 'Tanpa foto'));
            }

            const isi = GeoUtils.buatEl('div', 'isi-laporan');
            const barisLencana = GeoUtils.buatEl('div', 'lencana-baris');
            if (item.is_demo) barisLencana.append(GeoUtils.buatEl('span', 'tanda-contoh', 'CONTOH / DEMO'));

            const statusTeks = item.status === 'terverifikasi'
                ? 'Terverifikasi (belum dikonfirmasi petugas)'
                : item.status.toUpperCase();
            const lencanaStatus = GeoUtils.buatEl('span', 'lencana-status', statusTeks);
            lencanaStatus.dataset.status = item.status;
            barisLencana.append(lencanaStatus);
            isi.append(barisLencana, GeoUtils.buatEl('p', '', item.deskripsi));

            const infoMeta = [];
            if (item.lokasi_nama) infoMeta.push(item.lokasi_nama);
            if (item.nama_pelapor) infoMeta.push(`Pelapor: ${item.nama_pelapor}`);
            infoMeta.push(`Koordinat: ${item.latitude.toFixed(4)}, ${item.longitude.toFixed(4)}`);
            infoMeta.push(`Kejadian: ${GeoUtils.formatWaktu(item.waktu_kejadian)}`);
            isi.append(GeoUtils.buatEl('p', 'meta', infoMeta.join(' \u2022 ')));

            if (mode === 'riwayat' && item.status === 'ditolak' && item.alasan_penolakan) {
                isi.append(GeoUtils.buatEl('p', 'pesan-kesalahan', `Alasan penolakan: ${item.alasan_penolakan}`));
            }

            const aksi = GeoUtils.buatEl('div', 'aksi-kartu');
            const btnDetail = GeoUtils.buatEl('button', 'tombol-sekunder tombol-mini', 'Lihat detail');
            btnDetail.type = 'button';
            btnDetail.addEventListener('click', () => this.bukaDetailLaporan(item));
            aksi.append(btnDetail);

            if (mode === 'riwayat') {
                const btnHapus = GeoUtils.buatEl('button', 'tombol-sekunder tombol-mini tombol-bahaya', 'Hapus laporan');
                btnHapus.type = 'button';
                btnHapus.addEventListener('click', () => this.hapusLaporanSendiri(item));
                aksi.append(btnHapus);
            }

            if (mode === 'moderasi') {
                if (item.status === 'menunggu') {
                    const btnSetujui = GeoUtils.buatEl('button', 'tombol tombol-utama tombol-mini', 'Setujui');
                    btnSetujui.type = 'button';
                    btnSetujui.addEventListener('click', () => this.prosesModerasi(item.id, 'terverifikasi', null));

                    const btnTolak = GeoUtils.buatEl('button', 'tombol-sekunder tombol-mini tombol-bahaya', 'Tolak');
                    btnTolak.type = 'button';
                    btnTolak.addEventListener('click', () => {
                        const alasan = window.prompt('Masukkan alasan penolakan laporan:');
                        if (alasan && alasan.trim().length >= 5) {
                            this.prosesModerasi(item.id, 'ditolak', alasan.trim());
                        } else if (alasan !== null) {
                            alert('Alasan penolakan minimal 5 karakter.');
                        }
                    });
                    aksi.append(btnSetujui, btnTolak);
                } else if (item.status === 'terverifikasi') {
                    const btnSelesai = GeoUtils.buatEl('button', 'tombol-sekunder tombol-mini', 'Tandai selesai');
                    btnSelesai.type = 'button';
                    btnSelesai.addEventListener('click', () => this.prosesModerasi(item.id, 'selesai', null));
                    aksi.append(btnSelesai);
                }
            }

            isi.append(aksi);
            artikel.append(isi);
            return artikel;
        }

        async muatLaporanPublik() {
            const wadah = el('daftar-laporan');
            el('status-laporan').textContent = 'Memuat laporan warga...';
            const { data, error } = await this.service.ambilLaporanPublik();

            if (error) {
                el('status-laporan').textContent = `Gagal memuat laporan warga: ${error.message}`;
                return;
            }
            wadah.replaceChildren();
            if (!data || data.length === 0) {
                this.mapCtrl.tampilkanMarkerLaporan([]);
                el('status-laporan').textContent = 'Belum ada laporan terverifikasi saat ini.';
                return;
            }
            el('status-laporan').textContent = '';
            data.forEach((item) => wadah.append(this.renderKartuLaporan(item, 'publik')));
            this.mapCtrl.tampilkanMarkerLaporan(data);
        }

        async muatRiwayatSaya() {
            const wadah = el('daftar-riwayat');
            const { data, error } = await this.service.ambilRiwayatSaya(this.sesi.user.id);
            wadah.replaceChildren();
            if (error || !data || data.length === 0) {
                wadah.append(GeoUtils.buatEl('p', 'meta', 'Anda belum memiliki riwayat laporan.'));
                return;
            }
            data.forEach((item) => wadah.append(this.renderKartuLaporan(item, 'riwayat')));
        }

        async muatModerasiAdmin() {
            const wadah = el('daftar-moderasi');
            const { data, error } = await this.service.ambilAntreanModerasi();
            wadah.replaceChildren();
            if (error || !data || data.length === 0) {
                wadah.append(GeoUtils.buatEl('p', 'meta', 'Tidak ada laporan yang menunggu moderasi.'));
            } else {
                data.forEach((item) => wadah.append(this.renderKartuLaporan(item, 'moderasi')));
            }
            this.terapkanFilterModerasi();
        }

        terapkanFilterModerasi() {
            const daftarModerasi = el('daftar-moderasi');
            if (!daftarModerasi) return;
            const kartu = daftarModerasi.querySelectorAll('.kartu-laporan');
            let totalMenunggu = 0;
            let totalVerif = 0;
            kartu.forEach((k) => {
                const st = (k.querySelector('.lencana-status') || {}).dataset?.status || '';
                if (st === 'menunggu') totalMenunggu++;
                if (st === 'terverifikasi') totalVerif++;
                k.hidden = this.statusFilterMod !== 'semua' && st !== this.statusFilterMod;
            });
            const setCount = (key, val) => {
                const node = document.querySelector(`[data-count="${key}"]`);
                if (node) node.textContent = String(val);
            };
            setCount('semua', kartu.length);
            setCount('menunggu', totalMenunggu);
            setCount('terverifikasi', totalVerif);
            const badge = el('badge-moderasi');
            if (badge) {
                badge.textContent = String(totalMenunggu);
                badge.hidden = totalMenunggu === 0;
            }
        }

        bukaDetailLaporan(item) {
            const isi = el('isi-detail');
            isi.replaceChildren();
            if (item.is_demo) isi.append(GeoUtils.buatEl('p', 'tanda-contoh', 'CONTOH / DEMO — Data simulasi'));
            isi.append(GeoUtils.buatEl('p', 'banner-darurat', 'Status: Belum dikonfirmasi petugas resmi.'));

            if (item.foto_laporan && item.foto_laporan.length > 0) {
                const galeri = GeoUtils.buatEl('div', 'galeri-detail');
                item.foto_laporan.forEach((f) => {
                    const img = GeoUtils.buatEl('img');
                    img.src = this.service.urlFotoPublik(f.path_storage);
                    img.alt = 'Foto bukti laporan';
                    galeri.append(img);
                });
                isi.append(galeri);
            }

            isi.append(GeoUtils.buatEl('p', '', item.deskripsi));
            if (item.nama_pelapor) isi.append(GeoUtils.buatEl('p', 'meta', `Dilaporkan oleh: ${item.nama_pelapor}`));
            if (item.lokasi_nama) isi.append(GeoUtils.buatEl('p', 'meta', `Wilayah: ${item.lokasi_nama}`));
            isi.append(
                GeoUtils.buatEl('p', 'meta', `Koordinat: ${item.latitude}, ${item.longitude}`),
                GeoUtils.buatEl('p', 'meta', `Waktu kejadian: ${GeoUtils.formatWaktu(item.waktu_kejadian)}`)
            );
            el('modal-detail').showModal();
        }

        async prosesModerasi(laporanId, statusBaru, alasanPenolakan) {
            const { error } = await this.service.moderasi(laporanId, statusBaru, alasanPenolakan, this.sesi.user.id);
            if (error) {
                alert('Gagal memperbarui status laporan: ' + error.message);
                return;
            }
            await this.muatLaporanPublik();
            await this.muatModerasiAdmin();
        }

        async hapusLaporanSendiri(item) {
            if (!window.confirm('Yakin ingin menghapus laporan ini?')) return;
            const { error } = await this.service.hapusLaporan(item);
            if (error) {
                alert('Gagal menghapus laporan: ' + error.message);
                return;
            }
            await this.muatLaporanPublik();
            await this.muatRiwayatSaya();
        }

        bersihkanPratinjauFoto() {
            this.urlPratinjau.forEach((u) => URL.revokeObjectURL(u));
            this.urlPratinjau = [];
            if (el('foto-preview-grid')) {
                el('foto-preview-grid').replaceChildren();
                el('foto-preview-grid').hidden = true;
            }
            if (el('foto-empty-state')) el('foto-empty-state').hidden = false;
            if (el('foto-error-state')) el('foto-error-state').hidden = true;
            if (el('label-nama-foto')) el('label-nama-foto').textContent = 'Belum ada foto dipilih';
        }

        pasangFilterModerasi() {
            const btns = document.querySelectorAll('.mod-filter-btn');
            btns.forEach((btn) => {
                btn.addEventListener('click', () => {
                    this.statusFilterMod = btn.dataset.filterStatus;
                    btns.forEach((b) => {
                        const aktif = b === btn;
                        b.setAttribute('aria-pressed', String(aktif));
                        b.classList.toggle('mod-filter-aktif', aktif);
                    });
                    this.terapkanFilterModerasi();
                });
            });
        }

        pasangEvent() {
            document.querySelectorAll('[data-tutup]').forEach((btn) => {
                btn.addEventListener('click', () => el(btn.dataset.tutup)?.close());
            });
            document.querySelectorAll('dialog.modal-kotak').forEach((dlg) => {
                dlg.addEventListener('click', (e) => {
                    if (e.target === dlg) dlg.close();
                });
            });

            // Toggle popover profil inisial
            const trigger = el('profile-trigger');
            const popover = el('profile-popover');
            const container = el('profile-menu-container');
            if (trigger && popover && container) {
                trigger.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const akanBuka = popover.hidden;
                    popover.hidden = !akanBuka;
                    trigger.setAttribute('aria-expanded', String(akanBuka));
                });
                document.addEventListener('click', (e) => {
                    if (!container.contains(e.target) && !popover.hidden) {
                        popover.hidden = true;
                        trigger.setAttribute('aria-expanded', 'false');
                    }
                });
            }

            // Toggle sandi & tombol hint masuk
            if (el('btn-toggle-sandi') && el('input-sandi')) {
                el('btn-toggle-sandi').addEventListener('click', () => {
                    const sembunyi = el('input-sandi').type === 'password';
                    el('input-sandi').type = sembunyi ? 'text' : 'password';
                    el('btn-toggle-sandi').setAttribute('aria-label', sembunyi ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
                });
            }
            if (el('btn-hint-masuk')) {
                el('btn-hint-masuk').addEventListener('click', () => el('btn-buka-masuk')?.click());
            }

            // Toggle layer peta utama & filter waktu
            if (el('toggle-layer-hotspot')) {
                el('toggle-layer-hotspot').addEventListener('change', (e) => {
                    this.mapCtrl.aturVisibilitasLayer('hotspot', e.target.checked);
                });
            }
            if (el('toggle-layer-laporan')) {
                el('toggle-layer-laporan').addEventListener('change', (e) => {
                    this.mapCtrl.aturVisibilitasLayer('laporan', e.target.checked);
                });
            }
            document.querySelectorAll('.peta-waktu-btn').forEach((btn) => {
                btn.addEventListener('click', () => {
                    document.querySelectorAll('.peta-waktu-btn').forEach((b) => {
                        const aktif = b === btn;
                        b.setAttribute('aria-pressed', String(aktif));
                        b.classList.toggle('peta-waktu-aktif', aktif);
                    });
                    window.dispatchEvent(new CustomEvent('peta:filter-change', { detail: { waktu: btn.dataset.petaWaktu } }));
                });
            });

            // Pratinjau foto & penghitung karakter deskripsi
            if (el('input-foto')) {
                el('input-foto').addEventListener('change', () => {
                    const files = Array.from(el('input-foto').files || []);
                    if (files.length === 0) return this.bersihkanPratinjauFoto();
                    if (files.length > 3) {
                        this.bersihkanPratinjauFoto();
                        el('foto-error-state').textContent = 'Maksimal 3 foto bukti per laporan.';
                        el('foto-error-state').hidden = false;
                        el('input-foto').value = '';
                        return;
                    }
                    const invalid = files.some(
                        (f) => (!this.compressor.tipeValid.includes(f.type) && !/\.(jpe?g|png|webp)$/i.test(f.name))
                            || f.size > 5 * 1024 * 1024
                    );
                    if (invalid) {
                        this.bersihkanPratinjauFoto();
                        el('foto-error-state').textContent = 'Format harus JPG, PNG, atau WebP dengan ukuran maksimal 5 MB per foto.';
                        el('foto-error-state').hidden = false;
                        el('input-foto').value = '';
                        return;
                    }
                    this.bersihkanPratinjauFoto();
                    files.forEach((f) => {
                        const url = URL.createObjectURL(f);
                        this.urlPratinjau.push(url);
                        const img = document.createElement('img');
                        img.src = url;
                        img.alt = f.name;
                        img.className = 'w-full h-20 object-cover rounded-lg border wg-border';
                        el('foto-preview-grid').append(img);
                    });
                    el('label-nama-foto').textContent = files.length === 1 ? files[0].name : `${files.length} foto dipilih`;
                    el('foto-empty-state').hidden = true;
                    el('foto-preview-grid').hidden = false;
                });
            }

            if (el('input-deskripsi') && el('hitung-deskripsi')) {
                el('input-deskripsi').addEventListener('input', () => {
                    el('hitung-deskripsi').textContent = `${el('input-deskripsi').value.length}/300`;
                });
            }
            if (el('form-lapor')) {
                el('form-lapor').addEventListener('reset', () => {
                    setTimeout(() => {
                        this.bersihkanPratinjauFoto();
                        if (el('hitung-deskripsi')) el('hitung-deskripsi').textContent = '0/300';
                    }, 0);
                });
            }

            el('btn-buka-masuk').addEventListener('click', () => {
                el('galat-masuk').hidden = true;
                el('modal-masuk').showModal();
            });

            el('btn-buka-lapor').addEventListener('click', () => {
                if (!this.sesi) {
                    el('galat-masuk').textContent = 'Silakan masuk terlebih dahulu untuk membuat laporan kebakaran.';
                    el('galat-masuk').hidden = false;
                    el('modal-masuk').showModal();
                    return;
                }
                el('galat-lapor').hidden = true;
                if (el('info-pelapor-form') && this.profil) {
                    el('info-pelapor-form').textContent = `Pelapor: ${this.profil.nama_tampilan}`;
                }
                const kini = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
                el('input-waktu').value = kini;
                el('input-waktu').max = kini;
                el('modal-lapor').showModal();
                this.mapCtrl.siapkanPetaPin(this.koordinatPin, (lat, lon) => this.perbaruiPin(lat, lon));
                this.perbaruiPin(this.koordinatPin.lat, this.koordinatPin.lon);
            });

            el('btn-riwayat').addEventListener('click', () => el('panel-riwayat').scrollIntoView({ behavior: 'smooth' }));
            el('btn-moderasi').addEventListener('click', () => el('panel-moderasi').scrollIntoView({ behavior: 'smooth' }));
            el('btn-keluar').addEventListener('click', async () => {
                await this.service.keluar();
                await this.muatSesi();
            });

            el('btn-lokasi-saya').addEventListener('click', () => {
                if (!navigator.geolocation) {
                    alert('Browser Anda tidak mendukung geolokasi perangkat.');
                    return;
                }
                navigator.geolocation.getCurrentPosition(
                    (pos) => this.perbaruiPin(pos.coords.latitude, pos.coords.longitude),
                    () => alert('Gagal mengambil lokasi perangkat. Silakan geser pin pada peta secara manual.')
                );
            });

            el('form-masuk').addEventListener('submit', async (e) => {
                e.preventDefault();
                el('galat-masuk').hidden = true;
                const btn = el('btn-submit-masuk');
                btn.disabled = true;
                const { error } = await this.service.masuk(el('input-email').value.trim(), el('input-sandi').value);
                btn.disabled = false;
                if (error) {
                    el('galat-masuk').textContent = 'Email atau kata sandi salah.';
                    el('galat-masuk').hidden = false;
                    return;
                }
                el('form-masuk').reset();
                el('modal-masuk').close();
                await this.muatSesi();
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
                    if (!GeoUtils.dalamBatasIndonesia(this.koordinatPin.lat, this.koordinatPin.lon)) {
                        throw new Error('Pin lokasi harus berada di dalam wilayah Indonesia.');
                    }

                    const [bagianTanggal, bagianJam] = (el('input-waktu').value || '').split('T');
                    if (!bagianTanggal || !bagianJam) throw new Error('Waktu kejadian wajib diisi.');
                    const [tahun, bulan, hari] = bagianTanggal.split('-').map(Number);
                    const [jam, menit] = bagianJam.split(':').map(Number);
                    const waktuKejadian = new Date(tahun, bulan - 1, hari, jam, menit);
                    const selisihJam = (Date.now() - waktuKejadian.getTime()) / (1000 * 60 * 60);
                    if (Number.isNaN(waktuKejadian.getTime())) throw new Error('Format waktu kejadian tidak valid.');
                    if (selisihJam < -0.1) throw new Error('Waktu kejadian tidak boleh di masa depan.');
                    if (selisihJam > 24) throw new Error('Waktu kejadian maksimal 24 jam ke belakang dari sekarang.');

                    const deskripsi = el('input-deskripsi').value.trim();
                    if (deskripsi.length < 10 || deskripsi.length > 300) {
                        throw new Error('Deskripsi harus terdiri dari 10 hingga 300 karakter.');
                    }

                    const hasilKompres = [];
                    for (const f of berkasFoto) hasilKompres.push(await this.compressor.kompresDanHapusExif(f));

                    await this.service.kirimLaporan(
                        {
                            pelapor_id: this.sesi.user.id,
                            nama_pelapor: (this.profil && this.profil.nama_tampilan) || 'Warga',
                            latitude: this.koordinatPin.lat,
                            longitude: this.koordinatPin.lon,
                            lokasi_nama: this.alamatPin || null,
                            deskripsi,
                            waktu_kejadian: waktuKejadian.toISOString(),
                            status: 'menunggu',
                        },
                        hasilKompres,
                        this.sesi.user.id
                    );

                    el('form-lapor').reset();
                    el('modal-lapor').close();
                    alert('Laporan berhasil dikirim dan berstatus Menunggu verifikasi admin.');
                    await this.muatRiwayatSaya();
                    if (this.profil && this.profil.peran === 'admin') await this.muatModerasiAdmin();
                } catch (err) {
                    galat.textContent = err.message;
                    galat.hidden = false;
                } finally {
                    btn.disabled = false;
                    btn.textContent = 'Kirim laporan';
                }
            });

            this.pasangFilterModerasi();
        }

        async muatSesi() {
            await this.muatHotspotPeta();
            const { session, profil } = await this.service.ambilSesiDanProfil();
            this.sesi = session;
            this.profil = profil;

            const sudahMasuk = Boolean(this.sesi && this.profil);
            const adalahAdmin = sudahMasuk && this.profil.peran === 'admin';

            el('btn-buka-masuk').hidden = sudahMasuk;
            el('btn-keluar').hidden = !sudahMasuk;
            el('btn-riwayat').hidden = !sudahMasuk;
            el('btn-moderasi').hidden = !adalahAdmin;
            el('panel-riwayat').hidden = !sudahMasuk;
            el('panel-moderasi').hidden = !adalahAdmin;

            this.sinkronkanProfilSidebar();
            await this.muatLaporanPublik();
            if (sudahMasuk) await this.muatRiwayatSaya();
            if (adalahAdmin) await this.muatModerasiAdmin();
        }

        mulai() {
            this.pasangEvent();
            return this.muatSesi();
        }
    }

    const supabaseClient = (window.supabase && typeof window.supabase.createClient === 'function')
        ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
        : null;
    const app = new LaporanApp(
        new LaporanService(supabaseClient),
        new MapController(),
        new ImageCompressor(),
        new WeatherApiClient()
    );
    window.laporanApp = app;
    app.mulai();
})();