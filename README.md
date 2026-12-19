# Track survei foto udara

Dashboard rencana dan progres survei foto udara untuk **banyak project**. Admin membuat project dengan mengunggah KML, mengatur tim (jumlah personel bebas), lalu menyusun jadwal harian. Selain admin, siapa pun yang punya link bisa memantau progres setiap project per hari tanpa bisa mengubah apa pun.

Website resmi **Altimetri Spasial Teknologi**.

Fitur utama:
- Template KML siap pakai untuk project baru (`contoh/template-project-survei.kml`, bisa diunduh dari beranda dan form project).
- Editor titik CP/BM/CORS: geser titik di peta, ubah koordinat di tabel, tambah atau hapus titik. Titik yang sudah punya jadwal dikunci namanya. Baseline ke CORS ikut menyesuaikan.
- Daftar project dengan progres pemasangan, pengukuran, terbang, dan % realisasi.
- Peta Leaflet dengan basemap **Citra satelit Esri**, **Topografi Esri**, dan **OpenStreetMap** (pilih lewat ikon lapisan di kanan atas peta).
- Simbologi status yang konsisten di peta, daftar target, badge, dan grafik: **abu-abu = belum**, **oranye = rencana**, **hijau = selesai**, **merah = tidak terlaksana**. Garis tebal berwarna personel = jadwal pada tanggal yang dipilih.
- Jadwal per tanggal per personel, tombol Terlaksana/Tidak, catatan lapangan, jadwalkan ulang.
- Peta menampilkan semua progres sekaligus: grid diwarnai status terbang, titik CP/BM dibelah dua (kiri pemasangan, kanan pengukuran). Tidak perlu pindah ke mode Terbang.
- Unduhan peta kerja ukuran A3 landscape (JPG) dengan basemap aktif, CSV harian dan CSV seluruh progres, teks siap tempel ke WhatsApp: **Salin rencana** (urutan kerja per personel) dan **Salin laporan** (realisasi per personel dengan ✅ terlaksana, ❌ tidak terlaksana beserta alasan dan tanggal jadwal ulang, ⏳ belum dilaporkan, plus progres total).
- Login admin dengan username dan password dari Environment Variables Vercel.

## Arsitektur

| Bagian | Isi |
|---|---|
| `index.html` | Aplikasi web (satu halaman) |
| `api/*.js` | Vercel Functions: `auth` (login), `projects` (daftar, buat, ubah, hapus), `project` (detail satu project), `tasks` (simpan jadwal). Akses database ada di `api/_store.js` |
| Database | **Upstash Redis** lewat Vercel Marketplace (paket Free cukup) |
| `vendor/leaflet` | Pustaka peta Leaflet 1.9.4 (BSD-2) |
| `contoh/` | `template-project-survei.kml` (template kosong berstruktur benar) dan `SURVEI PLAN_KALTIM_REVISI.kml` (contoh nyata) |
| `assets/` | Logo, ikon, dan favicon Altimetri Spasial Teknologi |
| `dev-server.js` | Server lokal untuk uji coba (tidak dipakai di Vercel) |

Kunci di Redis: `tsv:projects` (data project dan tim), `tsv:geo:<id>` (geometri KML), `tsv:tasks:<id>` (satu entri per tugas), `tsv:login:<ip>` (pembatas percobaan login). Karena tiap tugas disimpan terpisah, dua admin yang mengubah tugas berbeda tidak saling menimpa.

Keamanan: token Upstash hanya dipakai di server Vercel dan tidak pernah dikirim ke browser. Semua perubahan data dicek login admin di server.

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

### 1. Hubungkan database Upstash Redis (sekali saja)
1. Buka project `track.altimetri` di dashboard Vercel → tab **Storage** → **Create Database** (atau **Browse Marketplace**).
2. Pilih **Upstash** → **Upstash for Redis** → **Continue**. Bila diminta, setujui pembuatan akun Upstash lewat Vercel (tidak perlu daftar terpisah).
3. Pilih paket **Free**, region **Singapore (ap-southeast-1)**, beri nama misalnya `track-survei`, lalu **Create**.
4. Di layar berikutnya **Connect Project** ke `track.altimetri` dan centang environment **Production**, **Preview**, dan **Development**.
5. Vercel otomatis menambahkan `KV_REST_API_URL` dan `KV_REST_API_TOKEN` (aplikasi juga mengenali `UPSTASH_REDIS_REST_URL` dan `UPSTASH_REDIS_REST_TOKEN`). Tidak perlu menyalin apa pun secara manual.

Paket Free Upstash: sekitar 500 ribu perintah per bulan dan 256 MB data, lebih dari cukup untuk beberapa project survei. Data tidak di-*pause* walau lama tidak dipakai.

### 2. Atur login admin
Vercel → project → **Settings → Environment Variables**, tambahkan (contoh lengkap di `.env.example`):

| Nama | Contoh nilai | Keterangan |
|---|---|---|
| `ADMIN_USERNAME` | `deden` | Username admin |
| `ADMIN_PASSWORD` | (password kuat) | Password admin |
| `ADMIN_USERS` | `deden:passA,rina:passB` | Opsional, untuk lebih dari satu admin |
| `AUTH_SECRET` | (teks acak ≥ 32 karakter) | Kunci tanda tangan sesi. Mengganti nilainya membuat semua admin ter-logout |

Akun dari Environment Variables adalah **admin utama**: akses semua project dan bisa membuka **Kelola akun** di header. Dari situ admin utama bisa menambah akun admin lain tanpa redeploy. Akun tambahan punya hak admin penuh (jadwal, status, laporan harian, keuangan, edit dan hapus project) tetapi hanya untuk project yang dicentang, project yang dibuatnya sendiri otomatis masuk aksesnya, dan di project lain hanya bisa melihat. Password akun tambahan disimpan sebagai hash scrypt di Redis (`tsv:users`), bisa direset admin utama (sesi lama langsung keluar) atau diganti sendiri lewat tombol **Akun**.

Untuk mengganti username atau password, ubah nilainya di sana lalu **Redeploy**. Sesi login berlaku 7 hari. Setelah 10 kali salah password, login dari alamat IP yang sama dikunci 15 menit.

### 3. Deploy ulang
Tab **Deployments** → titik tiga pada deploy terbaru → **Redeploy**. Variabel baru hanya terbaca setelah deploy ulang.

## Cara pakai
1. Buka situs, klik **Masuk admin**, isi username dan password.
2. **+ Project baru** → isi nama, klien, unggah KML → **Simpan**. Ringkasan isi KML tampil sebelum disimpan.
3. Bila ada perubahan posisi atau penambahan titik di lapangan: tombol **Edit titik CP/BM** di bagian atas halaman project.
4. Di halaman project: **Atur tim** untuk menambah, mengganti nama/warna, atau menonaktifkan personel.
5. Pilih tanggal, personel, dan jenis tugas, lalu klik titik/grid di peta atau di daftar. Klik lagi untuk membatalkan.
6. Setelah kerja lapangan, tandai **Terlaksana** atau **Tidak** dan isi catatan. Tugas yang tidak terlaksana bisa **Jadwalkan ulang** dari tabel Lacak semua tugas.
7. **Ubah project** (di header) untuk mengganti nama, mengganti KML, atau menghapus project.

Pengunjung tanpa login melihat daftar project dan setiap project dalam mode pantau. Data dimuat ulang otomatis tiap 1 menit.


## Pasang sebagai aplikasi (iPhone, iPad, Android)
Track Survei bisa dipasang di layar utama seperti aplikasi, dengan ikon logo Altimetri dan nama **Track Survei**, terbuka layar penuh tanpa bilah alamat browser.
- iPhone/iPad: buka situs di **Safari**, ketuk **Bagikan**, pilih **Tambah ke Layar Utama**, lalu **Tambah**. Petunjuk ini juga muncul otomatis sekali di Safari.
- Android: buka di Chrome, menu titik tiga, **Instal aplikasi** atau **Tambahkan ke layar utama**.
- Data selalu diambil langsung dari server saat ada sinyal. Tanpa sinyal, tampilan aplikasi tetap terbuka (dari cache) tetapi data project tidak bisa dimuat. Login di aplikasi terpisah dari login di Safari, jadi perlu masuk admin sekali lagi.
## Uji coba lokal
```bash
ADMIN_USERNAME=admin ADMIN_PASSWORD=rahasia node dev-server.js
```
Lalu buka http://localhost:3000. Tanpa `KV_REST_API_URL`, data disimpan di memori dan hilang saat server dimatikan. Tambahkan `KV_REST_API_URL` dan `KV_REST_API_TOKEN` untuk memakai database sungguhan.

## Catatan
- Situs publik: koordinat titik dan nama personel bisa dilihat siapa pun yang punya link.
- Urutan kerja: setiap tugas punya nomor urut per personel per tanggal (urutan klik saat menyusun rencana). Admin bisa menggesernya dengan tombol ▲▼ di daftar jadwal. Urutan ikut ke teks WhatsApp, CSV (kolom Urutan), dan peta unduhan.
- Jadwalkan ulang: begitu tugas ditandai **Tidak**, muncul jendela untuk memilih tanggal baru, personel, dan alasan. Tugas lama menampilkan tautan ke tanggal penggantinya, tugas baru diberi tanda pengganti dan ikut ke teks WhatsApp. Tugas yang lewat tanggal tanpa laporan juga bisa dijadwalkan ulang.
- Tab **Laporan harian**: laporan per tanggal mengikuti format laporan harian proyek (kop berulang tiap halaman, kondisi cuaca pagi/istirahat/sore, briefing, pekerjaan yang dilaksanakan terisi otomatis dari status tugas, pekerjaan lain, peta progres yang digambar otomatis, statistik persentase pemasangan/pengukuran/terbang, rencana pekerjaan besok (otomatis dari jadwal hari kerja berikutnya per orang sesuai urutan kerja, bisa diedit), kendala dan tindak lanjut (kendala, dampak, tindak lanjut, status; bisa diambil otomatis dari tugas berstatus Tidak), manpower dari kolom Jabatan di Atur tim, dokumentasi foto). Foto diambil dari link Google Drive (file harus dibagikan "Siapa saja yang memiliki link"), tidak disimpan di server. Tombol **Unduh PDF** langsung mengunduh file PDF A4 tanpa dialog cetak browser: dokumen dipecah per halaman A4 di layar (pratinjau = hasil), tiap halaman dirender dengan html2canvas (MIT, `vendor/html2canvas/`) lalu disusun menjadi PDF. Foto Drive dilewatkan lewat `/api/img?id=` (pass-through, tidak disimpan, cache 1 hari) supaya bisa masuk ke PDF. Admin mengisi, viewer melihat dan mengunduh. Data di key Redis `tsv:rep:<id>`, endpoint `/api/report`.
- Tab **Keuangan** (khusus admin) di halaman project: link folder Google Drive, catatan pemasukan/pengeluaran dengan kategori terpisah per jenis (pengeluaran dikelompokkan mengikuti pembagian biaya jasa konsultansi INKINDO: personel, perjalanan, peralatan, material, pengolahan, administrasi, plus Lainnya yang bisa diketik sendiri), saring per kategori, jumlah, dan link Drive nota/bukti (nota tidak diunggah ke aplikasi), ringkasan saldo, unduh CSV. Data di key Redis `tsv:fin:<id>`, endpoint `/api/finance` menolak non-admin (401).
- Tampilan peta unduhan bisa diatur admin per project (menu Ubah project): nama perusahaan/instansi, judul, subjudul, dan logo (logo Altimetri bawaan, unggah logo sendiri PNG/JPG, atau tanpa logo dan menampilkan nama perusahaan yang bisa diketik bebas). Logo disimpan di key Redis `tsv:logo:<id>` dan hanya dimuat saat mengunduh peta.
- Tombol **GeoPDF** membuat PDF geospasial (ISO 32000, `/VP` + `/Measure /GEO`) dari lembar yang sama. Frame peta bergeoreferensi dalam WGS 84 / Pseudo-Mercator (EPSG:3857, disertai WKT). Bisa dibuka di Avenza Maps (posisi GPS langsung, ukur jarak/luas, waypoint), QGIS/GDAL, dan Adobe Acrobat (alat geospasial dan pengukuran).
- **Link Drive project**: di Ubah project (atau Project baru) isi **Link folder Google Drive project**. Tombol **Buka Drive** muncul di bagian atas halaman project dan membuka folder di tab baru. Secara bawaan hanya admin project itu yang melihat tombol dan link-nya (link juga tidak dikirim ke viewer lewat API). Centang **Tampilkan tombol Drive juga untuk viewer** bila tim lapangan tanpa login perlu membukanya. Izin isi folder tetap diatur dari pengaturan berbagi Google Drive.
- Alat ukur di peta (tombol di bawah zoom, tersedia untuk admin dan viewer): **Ukur jarak** (klik titik demi titik), **Ukur luas** (klik sudut area, tampil juga keliling), dan **Koordinat titik** (lintang/bujur desimal dan UTM WGS84, klik CP/BM untuk koordinat titik itu). Klik dua kali atau Enter untuk selesai, Backspace untuk mengurungkan titik, Esc untuk batal. Jarak dihitung di ellipsoid WGS84 (Vincenty), luas lewat proyeksi UTM zona pusat area dengan koreksi faktor skala. Hasil ukur disimpan di browser (per project) dan bisa disalin.
- Tombol **KML** mengekspor peta ke KML: AOI, grid terbang dan titik CP/BM berwarna sesuai status progres (status, tanggal, personel, luas grid, koordinat UTM di ExtendedData), CORS, baseline, dan folder **Hasil ukur**. File ini bisa dibuka di Google Earth, QGIS, atau Avenza dan bisa diimpor ulang sebagai geometri project (folder Hasil ukur diabaikan saat impor).
- Unduh peta membuat lembar A3 landscape (3508×2480 px, ±300 dpi) memakai basemap yang sedang aktif: grid koordinat, panah utara, skala batang, logo dan judul, legenda, pembagian tugas, serta info sistem koordinat dan sumber basemap. Kalau tile basemap gagal dimuat, peta tetap diunduh sebagai PNG tanpa basemap.
- Versi lama (GitHub Pages dan artifact claude.ai) disimpan di folder `arsip/`.
