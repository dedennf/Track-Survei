# Track survei foto udara

Dashboard rencana dan progres survei foto udara untuk **banyak project**. Admin membuat project dengan mengunggah KML, mengatur tim (jumlah personel bebas), lalu menyusun jadwal harian. Selain admin, siapa pun yang punya link bisa memantau progres setiap project per hari tanpa bisa mengubah apa pun.

Fitur utama:
- Daftar project dengan progres pemasangan, pengukuran, terbang, dan % realisasi.
- Peta Leaflet dengan basemap **Citra satelit Esri**, **Topografi Esri**, dan **OpenStreetMap** (pilih lewat ikon lapisan di kanan atas peta).
- Simbologi status yang konsisten di peta, daftar target, badge, dan grafik: **abu-abu = belum**, **oranye = rencana**, **hijau = selesai**, **merah = tidak terlaksana**. Garis tebal berwarna personel = jadwal pada tanggal yang dipilih.
- Jadwal per tanggal per personel, tombol Terlaksana/Tidak, catatan lapangan, jadwalkan ulang.
- Unduhan peta kerja (PNG), CSV harian dan CSV seluruh progres, teks siap tempel ke WhatsApp.
- Login admin dengan username dan password dari Environment Variables Vercel.

## Arsitektur

| Bagian | Isi |
|---|---|
| `index.html` | Aplikasi web (satu halaman) |
| `api/*.js` | Vercel Functions: `auth` (login), `projects` (daftar, buat, ubah, hapus), `project` (detail satu project), `tasks` (simpan jadwal) |
| Database | **Upstash Redis** lewat Vercel Marketplace (paket gratis cukup) |
| `vendor/leaflet` | Pustaka peta Leaflet 1.9.4 (BSD-2) |
| `contoh/` | KML contoh: `SURVEI PLAN_KALTIM_REVISI.kml` |
| `dev-server.js` | Server lokal untuk uji coba (tidak dipakai di Vercel) |

Penyimpanan di Redis: `tsv:projects` (data project dan tim), `tsv:geo:<id>` (geometri KML), `tsv:tasks:<id>` (satu entri per tugas). Karena tiap tugas disimpan terpisah, dua admin yang mengubah tugas berbeda tidak saling menimpa.

## Format KML

Buat di Google Earth Pro dengan folder berikut, lalu **Save Place As → Kml (*.kml)** (bukan .kmz):

| Folder | Isi | Dipakai sebagai |
|---|---|---|
| `CP` | Titik (Point), nama CP01, CP02, … | Target pemasangan dan pengukuran |
| `BM` | Titik, nama BM01, … | Target pemasangan dan pengukuran |
| `CORS` | Titik stasiun CORS | Referensi baseline |
| `GRID TERBANG` | Poligon, nama A1, A2, … | Target terbang |
| `AOI` | Poligon batas area | Batas AOI di peta |
| `BASELINE` | Garis (opsional) | Garis baseline di peta |

Bila folder tidak bernama persis seperti di atas, titik dikenali dari awalan namanya (BM…, CORS…, sisanya CP).

## Deploy di Vercel

### 1. Hubungkan database (sekali saja)
1. Buka project di dashboard Vercel → tab **Storage** → **Create Database** (atau **Browse Marketplace**) → pilih **Upstash** → **Upstash for Redis**.
2. Pilih paket **Free**, region terdekat (misalnya Singapore), lalu **Connect** ke project ini untuk environment Production, Preview, dan Development.
3. Vercel otomatis menambahkan variabel `KV_REST_API_URL` dan `KV_REST_API_TOKEN` (atau `UPSTASH_REDIS_REST_URL` dan `UPSTASH_REDIS_REST_TOKEN`). Keduanya dikenali aplikasi.

### 2. Atur login admin
Vercel → project → **Settings → Environment Variables**, tambahkan (contoh lengkap di `.env.example`):

| Nama | Contoh nilai | Keterangan |
|---|---|---|
| `ADMIN_USERNAME` | `deden` | Username admin |
| `ADMIN_PASSWORD` | (password kuat) | Password admin |
| `ADMIN_USERS` | `deden:passA,rina:passB` | Opsional, untuk lebih dari satu admin |
| `AUTH_SECRET` | (teks acak ≥ 32 karakter) | Kunci tanda tangan sesi. Mengganti nilainya membuat semua admin ter-logout |

Untuk mengganti username atau password, ubah nilainya di sana lalu **Redeploy**. Sesi login berlaku 7 hari. Setelah 10 kali salah password, login dari alamat IP yang sama dikunci 15 menit.

### 3. Deploy ulang
Tab **Deployments** → titik tiga pada deploy terbaru → **Redeploy**. Variabel baru hanya terbaca setelah deploy ulang.

## Cara pakai
1. Buka situs, klik **Masuk admin**, isi username dan password.
2. **+ Project baru** → isi nama, klien, unggah KML → **Simpan**. Ringkasan isi KML tampil sebelum disimpan.
3. Di halaman project: **Atur tim** untuk menambah, mengganti nama/warna, atau menonaktifkan personel.
4. Pilih tanggal, personel, dan jenis tugas, lalu klik titik/grid di peta atau di daftar. Klik lagi untuk membatalkan.
5. Setelah kerja lapangan, tandai **Terlaksana** atau **Tidak** dan isi catatan. Tugas yang tidak terlaksana bisa **Jadwalkan ulang** dari tabel Lacak semua tugas.
6. **Ubah project** (di header) untuk mengganti nama, mengganti KML, atau menghapus project.

Pengunjung tanpa login melihat daftar project dan setiap project dalam mode pantau. Data dimuat ulang otomatis tiap 1 menit.

## Uji coba lokal
```bash
ADMIN_USERNAME=admin ADMIN_PASSWORD=rahasia node dev-server.js
```
Lalu buka http://localhost:3000. Tanpa variabel Upstash, data disimpan di memori dan hilang saat server dimatikan.

## Catatan
- Situs publik: koordinat titik dan nama personel bisa dilihat siapa pun yang punya link.
- Ekspor PNG berisi peta vektor (tanpa basemap) agar ringan dan jelas saat dicetak atau dikirim lewat WhatsApp.
- Versi lama (GitHub Pages dan artifact claude.ai) disimpan di folder `arsip/`.
