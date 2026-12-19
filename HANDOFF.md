# Serah-terima: Dashboard rencana survei foto udara Kaltim

Untuk Claude di session baru: baca seluruh file ini dulu, lalu lanjutkan dari bagian **Pekerjaan berikutnya**. Semua keputusan di bawah sudah disetujui pengguna, jadi jangan ditanyakan ulang. Bahasa percakapan: Indonesia.

## Tujuan
Aplikasi perencanaan pengukuran untuk survei foto udara (AOI PT. Agri Eastborneo Ken, Kalimantan Timur):
- **3 personel**, namanya bisa diubah.
- **3 tugas**: Pemasangan dan Pengukuran untuk titik CP/BM, Terbang untuk grid A1–A41 dari KML.
- **Output**: jadwal kerja per tanggal (default besok), dikelompokkan per orang, plus peta kerja yang bisa diunduh (PNG), CSV, dan teks untuk WhatsApp.
- **Tracking progres**: rencana mana yang terlaksana dan mana yang tidak, dalam bentuk dashboard.

## Sumber data
`SURVEI PLAN_KALTIM_REVISI.kml` (Google Earth Pro), sudah dikonversi ke `data-kml.json`:
- `pts`: 25 CP (CP01–CP25), 3 BM (BM01–BM03), 1 CORS (CKKA). Field `id`, `k` (jenis), `x` (lon), `y` (lat), `h`.
- `grids`: 41 poligon A1–A41 (`c` = koordinat [lon,lat]).
- `aoi`: poligon batas AOI (±2.603 ha). `lines`: baseline CKKA–BM01/02/03.
- Total luas grid ±3.423 ha, lebih besar dari AOI (grid melewati batas AOI).

## Yang sudah selesai
1. **Versi claude.ai artifact** (berjalan): https://claude.ai/artifact/Nshd4Qrw2LoX1DhmwHyDKb
   File: `index-claude-artifact.html` (template tanpa data: `template-claude-artifact.html`, placeholder `__DATA__` diisi isi `data-kml.json`).
   Fitur: peta SVG vektor (zoom/pan/pinch, warna per status dan personel), panel Susun rencana, jadwal harian dengan tombol Terlaksana/Tidak dan catatan, KPI progres per tugas, % realisasi, rekap per hari, per personel, tabel lacak semua tugas dengan filter dan "Jadwalkan ulang", peringatan pengukuran pada titik yang belum terpasang. Penyimpanan via `claude.use("db")`, fallback localStorage.
2. Model data tugas: `{id, date:"YYYY-MM-DD", type:"pasang"|"ukur"|"terbang", target:"CP03"|"BM01"|"A12", person:0|1|2, status:"rencana"|"selesai"|"tidak", note, ts}`. `id = date_type_target`.

## Keputusan pengguna: pindah ke GitHub (Opsi A)
- Host di **GitHub Pages**. Siapa pun dengan link bisa **memantau (read-only)** tanpa login.
- **Hanya admin yang bisa mengubah**: tombol "Masuk admin" di header, isi owner/repo/branch dan token GitHub fine-grained (izin Contents: Read and write khusus repo ini). Token disimpan di sessionStorage, atau localStorage bila "Ingat di browser ini" dicentang. Token tidak pernah ditulis ke repo atau chat.
- Data rencana disimpan di repo sebagai `data/tasks.json`:
  `{"version":1,"updated":"ISO","names":[3 nama],"tasks":[...]}`, satu tugas per baris agar diff rapi.
- Pengguna sudah diberi tahu dan menerima bahwa repo/Pages publik berarti koordinat dan nama personel bisa dilihat publik.
- Di laptop pengguna **belum ada git maupun GitHub CLI**.

## Status versi GitHub: SELESAI (langkah 1–6), sudah di-push
- `gh-template-WIP.html` sudah lengkap: lapisan GitHub (viewer via Pages + fallback contents API, admin via token, simpan PUT dengan debounce 2,5 dtk, penanganan konflik 409/422, polling 60 dtk admin / 2 mnt viewer, peringatan beforeunload), mode pantau tanpa tombol aksi, unduhan via Blob.
- `index.html`, `data/tasks.json`, `.nojekyll`, `README.md` sudah dibuat.
- Diuji di Chromium dengan GitHub API tiruan: viewer, token salah, login, simpan, konflik, catatan, unduh CSV/PNG, reload sesi, logout. Tanpa error JS.

## Upgrade v2 (multi-project, database, login env Vercel)
Permintaan pengguna: (1) multi-project via unggah KML dengan struktur sama, butuh database, (2) jumlah personel bebas, (3) simbologi beda untuk belum/rencana/selesai, (4) non-admin hanya memantau progres tiap project per hari, (5) basemap OSM/ArcGIS, (6) login username/password dari environment Vercel.

Dikerjakan:
- `index.html` ditulis ulang: beranda daftar project + progres, halaman project (`#/p/<id>`), Leaflet (vendor/leaflet) dengan basemap Esri Imagery, Esri Topo, OSM. Warna status: belum #94a3b8, rencana #f59e0b, selesai #16a34a, tidak #dc2626. Garis tebal warna personel = jadwal tanggal terpilih.
- Parser KML di browser (folder CP/BM/CORS/GRID TERBANG/AOI/BASELINE, fallback awalan nama).
- `api/` Vercel Functions (tanpa dependensi npm). Database: **Upstash Redis** (pengguna sempat minta Supabase, lalu Supabase tidak bisa dipakai, jadi kembali ke Upstash). `api/_store.js` memanggil REST pipeline Upstash dengan env `KV_REST_API_URL`/`KV_REST_API_TOKEN` (atau `UPSTASH_REDIS_REST_*`). Tanpa env lokal memakai store memori. Adapter diuji terhadap tiruan REST Upstash, belum terhadap Upstash asli.
- Model tugas: `person` sekarang id string personel (bukan indeks). Tim: `[{id,name,color,active}]` di dalam data project.
- Diuji lokal dengan `dev-server.js` (store memori) + Playwright: login, buat project dari KML contoh, atur tim 5 orang, jadwal, status, catatan, simbologi peta, unduhan, mode pantau (POST ditolak 401), ubah nama project, tampilan HP. Tanpa error JS.
- File lama: `gh-template-WIP.html`, `data/tasks.json`, `data-kml.json`, `.nojekyll` dihapus. KML pindah ke `contoh/`, artifact lama ke `arsip/`.

## Tambahan v2.1 (sudah live setelah merge)
- Template KML `contoh/template-project-survei.kml` (6 grid, 5 CP, 2 BM, 1 CORS, AOI, baseline), tombol unduh di beranda (admin) dan form project.
- Editor titik (admin): tombol "Edit titik CP/BM". Marker bisa digeser, tabel jenis/nama/lintang/bujur/tinggi, tambah titik dengan klik peta, hapus. Titik yang punya jadwal dikunci nama dan tidak bisa dihapus. Baseline CORS-BM diperbarui otomatis. Simpan lewat PUT /api/projects dengan geo baru.
- Branding Altimetri: `assets/altimetri-logo.png` (dipotong dari lampiran pengguna, latar transparan), `altimetri-mark.png`, `favicon.png`. Top bar putih + logo, hero gradien navy #1d2b71 → biru → teal #2a9d8f, kartu putih berbayang, statistik beranda, cincin progres per project, footer, logo di ekspor PNG.
- Perbaikan: peta zoom maksimal saat pindah project dari beranda (ukuran Leaflet basi), sekarang invalidateSize sebelum fitBounds.

## Pekerjaan berikutnya
1. Pengguna menambahkan Upstash for Redis lewat Vercel Storage dan mengisi env login (README).
2. Uji di preview deploy branch, lalu merge ke `main` untuk produksi (https://trackaltimetri.vercel.app/).
3. Buat project Kaltim dari `contoh/SURVEI PLAN_KALTIM_REVISI.kml`.

## v2.2 (peta overlay penuh + unduh peta A3)
- Peta selalu menampilkan semua progres: grid diwarnai status terbang, titik pakai ikon dua belahan (kiri pasang, kanan ukur), cincin warna personel bila ada tugas di tanggal terpilih. Klik grid = jadwal terbang, klik titik = jenis yang dipilih (pasang/ukur).
- `buildSheet()` di index.html: lembar A3 landscape, tile basemap aktif (Esri Imagery/Topo/OSM) dijahit di canvas lalu digabung dengan overlay SVG. Batas 360 tile, 8 unduhan paralel. Fallback PNG tanpa basemap kalau tile gagal (CORS).
- Diuji dengan tile tiruan. Tile Esri/OSM asli belum bisa diuji dari container, cek di situs langsung.

## v2.3 (branding peta + GeoPDF)
- Branding per project di `project.brand = {org,title,sub,mode:'def'|'own'|'none',logo:bool}`. Logo data URI di `tsv:logo:<id>` (maks ±300 KB, divalidasi `cleanLogo`), diambil lewat `GET /api/project?id=..&logo=1`.
- `geoPdf()` di index.html menulis PDF 1.7 satu halaman: gambar JPEG lembar A3 (DCTDecode) + viewport bergeoreferensi pada frame peta (GPTS 4 sudut, LPTS, GCS PROJCS EPSG:3857 + WKT).
- Diuji dengan GDAL 3.8: driver terbaca "PDF/Geospatial PDF", CRS EPSG:3857, posisi CP01 dan BM03 dari koordinat KML jatuh tepat di simbolnya. Belum diuji langsung di Avenza Maps.

## v2.4 (urutan kerja + keuangan)
- Task punya `ord` (1..n per tanggal per personel). Klien: `cmpOrd`, `seq`, `renum`, `move`. Tugas lama tanpa `ord` diurutkan jenis lalu nama sampai pertama kali digeser.
- Keuangan: `api/finance.js` (GET/PUT, admin saja, revisi `rev` untuk cegah tabrakan, 409 bila basi). `cleanFin` memvalidasi link https, jumlah rupiah bulat, maks 2000 catatan.
- Diuji: urutan klik tersimpan, geser naik/turun bertahan setelah reload, teks/CSV/peta mengikuti urutan, viewer tanpa tombol geser dan tanpa tab keuangan, GET finance viewer 401, PUT revisi basi 409.

## v2.5 (jadwalkan ulang)
- Task `re` (tanggal pengganti, di tugas yang tidak terlaksana) dan `from` (tanggal asal, di tugas pengganti). Dialog `#dRe` dibuka otomatis dari `setSt(...,'tidak')` dan dari tombol Jadwalkan ulang.

## v2.6 (laporan harian)
- `api/report.js` (GET publik: daftar tanggal atau satu laporan, PUT/DELETE admin). `cleanReport` + `cleanRepCfg` (kop: logo kiri brand/none, teks kanan, lokasi, zona waktu) di `project.repcfg`. Tim punya `role` (jabatan).
- Field `next` di laporan: teks manual rencana besok (kosong = otomatis dari `nextPlan(d)`, yaitu tanggal pertama setelah d yang punya tugas dalam 14 hari, satu baris per orang sesuai `seq`). Dipakai juga di teks Salin laporan WhatsApp.
- Field `issues[]` di laporan: {text, impact, action, status belum|proses|selesai}, maks 15. Tombol "Ambil dari tugas tidak terlaksana" membuat item dari tugas status `tidak` (catatan tugas dan tanggal reschedule `re`), tanpa duplikat. Di dokumen tampil sebagai tabel KENDALA DAN TINDAK LANJUT sebelum MANPOWER, atau "Tidak ada kendala." bila kosong.
- Klien: `loadRep`, `renderRepForm`, `renderRepDoc`, `repMap` (canvas peta progres dari tile basemap aktif), `renderRepDoc` menyusun blok (zona `box` berbingkai atau `free`), mengukur tinggi tiap blok di `#rpMeasure` (lebar 794px) lalu membagi ke halaman `.rpage` 794x1123px (A4 @96dpi) dengan kop dan nomor halaman di setiap halaman. `printRep` (tombol Unduh PDF) memuat `vendor/html2canvas` saat dibutuhkan, merender tiap `.rpage` (scale 2) ke JPEG, lalu `imgPdf()` menulis PDF multi-halaman A4 sendiri (DCTDecode). Foto Drive lewat `api/img.js` (proxy khusus id Drive, thumbnail lalu lh3, maks 4 MB, tanpa penyimpanan). `vercel.json` mengecualikan `/api/img` dari header no-store.
- Foto Drive: link diubah ke `drive.google.com/thumbnail?id=…&sz=w1600`, cadangan `lh3.googleusercontent.com/d/…`. Diuji dengan respons tiruan, akses Drive asli belum diuji dari container.

## v2.7 (akun admin per project)
- Admin utama = akun env (`ADMIN_USERNAME`/`ADMIN_USERS`), `owner:true`, semua project, satu-satunya yang boleh `/api/users`.
- Akun tambahan di Redis hash `tsv:users` (username → {u, name, projects[], salt, hash scrypt, stamp, created, updated, by}). `stamp` acak diganti saat password diubah, dan token sesi menyimpan `s`=stamp, jadi reset password atau hapus akun langsung mematikan sesi lama.
- `session(req)` di `_lib.js` sekarang async dan mengembalikan {u, name, owner, projects}. `requireAdmin(req, pid)` async dan memeriksa akses project (403 bila tidak punya). POST project oleh akun tambahan otomatis menambah id ke `projects` akun itu. DELETE project membersihkan id dari semua akun.
- `/api/auth`: GET mengembalikan owner/projects, PUT ganti password sendiri (akun tambahan, perlu password lama).
- Klien: `me.logged` (punya sesi) dibedakan dari `me.admin` (boleh edit layar ini), dihitung di `syncAdmin()`. Kelas body `anon` menyembunyikan elemen `.lg` (tombol Akun, Keluar). Dialog `#dAcc`: owner mengelola akun, akun lain ganti password. `poll()` menyegarkan daftar akses akun tambahan tiap 60 detik.

## v2.8 (alat ukur peta + ekspor KML)
- `MS` state, `msInit` (kontrol Leaflet `.mstool` + panel `#msBox`), `msStart/msClick/msFinish/msUndo/msCancel`, `msDraw` (layer `MS.grp`), `msDrawTmp` (garis/poligon sementara di `MS.tmp`). Klik grid/titik diabaikan untuk tugas selama mode ukur aktif. Hasil di localStorage `tsv-ms-<projectId>`.
- Perhitungan: `vinc()` Vincenty inverse WGS84, `msArea()` lewat `utmZ()` (meridian tengah zona centroid) dibagi kuadrat `utmK()`. `utm()` lat/lon ke UTM. Sudah dicocokkan dengan pyproj: jarak dan UTM sama sampai milimeter, luas 3,55 km² selisih < 1 m².
- `kmlExport()` menulis KML 2.2 dengan style per status (warna aabbggrr), folder AOI, Grid terbang, Titik CP, Titik BM, CORS, Baseline, Hasil ukur. `parseKml` melewati folder bernama HASIL UKUR supaya ekspor bisa diimpor ulang (dites: jumlah dan id titik/grid sama dengan KML asli).

## v2.9 (tampilan HP)
- Blok CSS `@media(max-width:640px)` dan `@media(max-width:400px)` di akhir `<style>` supaya menang atas aturan sebelumnya. Elemen `.tl` (label panjang) disembunyikan di HP dan `.ts` (label pendek) ditampilkan.
- Header HP satu baris (logo, ikon muat ulang, Akun/Keluar atau Masuk admin) dengan pilihan project di baris kedua. Tab project lengket (sticky) di atas saat menggulir. Kartu angka beranda, KPI, dan keuangan 2 kolom. Dialog Atur tim disusun ulang. Panel hasil ukur pindah ke bawah peta. Form keuangan satu kolom.
- `fitRep()` mengecilkan pratinjau halaman A4 laporan dengan CSS zoom sesuai lebar layar, lalu mengembalikannya ke ukuran penuh saat PDF dibuat.

## v2.10 (aplikasi layar utama / PWA)
- `manifest.webmanifest` (nama Track Survei, standalone, ikon 192/512/maskable), meta `apple-mobile-web-app-*` dan `apple-touch-icon` `assets/icon-180.png`. Ikon dibuat dari `assets/altimetri-mark.png` di latar putih.
- `sw.js`: network first untuk semua GET same-origin selain `/api/`, cache `tsv-shell-v1` hanya sebagai cadangan offline. Ganti nama cache bila ingin membuang cache lama. `vercel.json` memberi `no-cache` untuk `sw.js` dan manifest.
- Banner `#inst` petunjuk Tambah ke Layar Utama muncul di Safari iOS/iPadOS yang belum terpasang, bisa ditutup (muncul lagi setelah 14 hari). Mode standalone memakai `env(safe-area-inset-*)`.

## v2.11 (link Drive per project)
- Field project `drive` (https) dan `driveView` (bool) di `cleanMeta`, validasi `httpsUrl()`. `viewProject(p, ss)` mengosongkan `drive` untuk yang tidak punya akses project bila `driveView` false, dipakai di GET `/api/project` dan `/api/projects`.
- Klien: input `#pDrive`, `#pDriveView` di dialog project, tombol `#bDrive` (a target _blank) di hero, diisi di `showProject()`. Project dimuat ulang setelah login/logout supaya link ikut berubah.
