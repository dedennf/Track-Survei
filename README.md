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
| `api/*.js` | Vercel Functions: `auth` (login), `projects` (daftar, buat, ubah, hapus), `project` (detail satu project), `tasks` (simpan jadwal). Akses database ada di `api/_store.js` |
| Database | **Supabase** (Postgres). Skema di `supabase/schema.sql` |
| `vendor/leaflet` | Pustaka peta Leaflet 1.9.4 (BSD-2) |
| `contoh/` | KML contoh: `SURVEI PLAN_KALTIM_REVISI.kml` |
| `dev-server.js` | Server lokal untuk uji coba (tidak dipakai di Vercel) |

Tabel: `tsv_projects` (data project dan tim), `tsv_geo` (geometri KML), `tsv_tasks` (satu baris per tugas), `tsv_login` (pembatas percobaan login). Karena tiap tugas satu baris, dua admin yang mengubah tugas berbeda tidak saling menimpa. Menghapus project otomatis menghapus geometri dan tugasnya.

Keamanan: RLS aktif tanpa policy, jadi kunci publik (anon/publishable) tidak bisa membaca atau menulis apa pun. Hanya server Vercel yang memegang kunci rahasia (secret/service_role). Kunci itu tidak pernah dikirim ke browser.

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

### 1. Siapkan Supabase (sekali saja)
1. Buat project di https://supabase.com/dashboard (paket Free cukup, region **Southeast Asia (Singapore)**).
2. Buka **SQL Editor → New query**, tempel seluruh isi `supabase/schema.sql`, klik **Run**. Harus muncul "Success. No rows returned".
3. Hubungkan ke Vercel, pilih salah satu:
   - **Integrasi (lebih mudah):** Vercel → project → **Storage → Connect Database / Browse Marketplace → Supabase**, pilih project Supabase tadi. Variabel `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` terisi otomatis.
   - **Manual:** di Supabase buka **Project Settings → API Keys** (dan **Data API** untuk URL). Di Vercel **Settings → Environment Variables** isi `SUPABASE_URL` (mis. `https://abcd1234.supabase.co`) dan `SUPABASE_SECRET_KEY` (kunci `sb_secret_…`) atau `SUPABASE_SERVICE_ROLE_KEY` (kunci lama `service_role`).
4. Jangan pernah menaruh kunci secret/service_role di kode, chat, atau grup WhatsApp.

Catatan paket Free Supabase: project yang tidak dipakai sekitar 1 minggu akan di-*pause* dan perlu di-*restore* dari dashboard Supabase. Selama dashboard dibuka tim secara rutin, project tetap aktif.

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
Lalu buka http://localhost:3000. Tanpa `SUPABASE_URL`, data disimpan di memori dan hilang saat server dimatikan. Tambahkan `SUPABASE_URL` dan `SUPABASE_SECRET_KEY` untuk memakai database sungguhan.

## Catatan
- Situs publik: koordinat titik dan nama personel bisa dilihat siapa pun yang punya link.
- Ekspor PNG berisi peta vektor (tanpa basemap) agar ringan dan jelas saat dicetak atau dikirim lewat WhatsApp.
- Versi lama (GitHub Pages dan artifact claude.ai) disimpan di folder `arsip/`.
