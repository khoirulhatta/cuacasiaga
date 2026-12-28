# WeatherGuard Indonesia (`cuacasiaga`)

Dasbor pemantauan cuaca, kualitas udara, citra radar lokal, peta titik panas, indikator risiko kebakaran berbasis cuaca, serta pelaporan warga untuk seluruh wilayah Indonesia.

**Demo Produksi:** https://cuacasiaga.vercel.app

---

## Fitur Utama

* **Cuaca & Prakiraan:** Menampilkan cuaca saat ini, kelembapan, kecepatan angin, curah hujan, peluang hujan, dan prakiraan cuaca menggunakan data Open-Meteo.
* **Citra Radar Lokal & Satelit:** Animasi radar hujan dari RainViewer dengan opsi peta dasar citra satelit (Esri World Imagery).
* **Kualitas Udara:** Indikator US AQI dan nilai PM2.5 untuk lokasi yang dipilih.
* **Indikator Risiko Kebakaran:** Perhitungan skor indikatif (0–18 poin) dari 6 faktor—hari kering berturut-turut, total hujan 7 hari, suhu maksimum, kelembapan, kecepatan angin, dan jumlah hotspot radius 50 km—dilengkapi fitur simulasi skor. *(Bersifat indikatif dan bukan peringatan resmi.)*
* **Peta Interaktif Titik Panas & Laporan Warga:** Menampilkan titik panas 24 jam terakhir dari NASA FIRMS (VIIRS NOAA-20, NOAA-21 & MODIS) serta laporan warga terverifikasi dengan peta Leaflet/OpenStreetMap. Klik titik mana saja pada peta untuk mengecek cuaca dan risiko kebakaran di lokasi tersebut.
* **Autentikasi & Pelaporan Warga (RBAC):**
  * **Pengunjung (tanpa login):** Melihat informasi cuaca dan laporan warga berstatus `terverifikasi`.
  * **Pengguna terdaftar:** Mengirim laporan baru beserta foto (otomatis berstatus `menunggu`) dan menghapus laporannya sendiri.
  * **Admin:** Memoderasi dan memverifikasi laporan warga.

---

## Teknologi yang Digunakan

* **Backend:** Python, Flask (`app.py`, `services/`)
* **Frontend:** HTML, CSS, JavaScript (OOP ES6), Tailwind CSS, Leaflet (`public/`)
* **Database, Auth & Storage:** Supabase (PostgreSQL, Auth, Storage bucket `foto-laporan`)
* **Hosting:** Vercel (`vercel.json` untuk HTTP security headers)
* **Sumber Data:** NASA FIRMS, RainViewer, Open-Meteo, OpenStreetMap, Esri World Imagery
* **Testing:** `pytest`

---

## Struktur Proyek

```text
cuacasiaga/
├── app.py                  # Entry point server Flask & endpoint API
├── vercel.json             # Konfigurasi HTTP security headers (CSP, dll.)
├── requirements.txt        # Dependensi produksi
├── requirements-dev.txt    # Dependensi pengembangan & pengujian
├── pytest.ini              # Konfigurasi pytest
├── data/
│   └── lokasi.json         # Data wilayah/lokasi
├── public/
│   ├── index.html          # Halaman utama dasbor
│   ├── css/style.css       # Gaya tambahan
│   └── js/                 # main.js, laporan.js, core.js, supabase.min.js
├── services/               # Integrasi API, cache, & perhitungan risiko kebakaran
└── tests/                  # Unit test & API test (pytest)
```

---

## Keamanan yang Diterapkan

* **Enkripsi:** HTTPS (TLS 1.2/1.3) dengan HSTS otomatis di Vercel (*in transit*), enkripsi volume database/Storage AES-256 di Supabase (*at rest*), serta hashing password `bcrypt` oleh Supabase Auth.
* **HTTP Security Headers (`vercel.json`):** `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, dan `Permissions-Policy`.
* **Kontrol Akses Database (Supabase RLS):** Row Level Security aktif pada seluruh tabel `public` (`laporan`, `foto_laporan`, `profiles`, `pengaturan`), penerapan *least privilege* melalui `REVOKE` hak berlebih, dan penguncian `SET search_path = ''` pada fungsi `public.is_admin()`.
* **Keamanan Unggah File:** Bucket `foto-laporan` membatasi ukuran maksimal **512 KB**, hanya mengizinkan `image/jpeg`, `image/png`, dan `image/webp`, serta mengisolasi unggah/hapus berdasarkan folder `auth.uid()`.
* **Manajemen Rahasia & Library:** API key NASA FIRMS disimpan di sisi server (`.env` / environment variable, tidak di frontend) dan library `supabase.min.js` di-host lokal di `public/js/`.

---

## Menjalankan Secara Lokal

1. **Clone repositori dan masuk ke folder proyek**
   ```bash
   git clone <URL_REPOSITORI_GITHUB>
   cd cuacasiaga
   ```

2. **Buat virtual environment dan instal dependensi**
   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt -r requirements-dev.txt
   ```

3. **Siapkan environment variable**
   Buat file `.env` di root folder (jangan di-commit ke Git) dan isi kunci API yang dibutuhkan backend, seperti `MAP_KEY` untuk NASA FIRMS.

4. **Jalankan aplikasi**
   ```bash
   python app.py
   ```

5. **Jalankan pengujian otomatis**
   ```bash
   pytest
   ```

---

## Identitas Proyek

* **Mata Kuliah:** [Nama Mata Kuliah RPL]
* **Pengembang:** [Nama Lengkap / NIM]
* **Dosen Pengampu:** [Nama Dosen]