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

## Status draf versi GitHub: `gh-template-WIP.html` (BELUM JALAN)
Sudah dikerjakan:
- Meta claude:search diganti meta description; `<body class="viewer">`.
- CSS: `.viewer .adm{display:none}`, `body:not(.viewer) .vw{display:none}`, gaya form admin dan status.
- Header: tombol Muat ulang (`data-act="refresh"`), Keluar admin (`data-act="logout"`), form `#admForm` (`#cOwner #cRepo #cBranch #cToken #cRemember #admErr`).
- Panel rencana: `#planTitle`, `#typeLbl`; elemen khusus admin diberi kelas `adm`. Tombol unduh tidak lagi disembunyikan.
- Footer `#srcInfo`.
- `let mode='wait',db=null,dl=null;` sudah diganti `let admin=false,loaded=false;`. **Akibatnya script sekarang rusak** sampai langkah di bawah selesai.

## Pekerjaan berikutnya (di `gh-template-WIP.html`)
1. Ganti blok `setMode … putNames` dengan lapisan GitHub:
   - Konfigurasi otomatis dari URL: di `*.github.io`, owner = subdomain dan repo = segmen path pertama. Branch `main`, path `data/tasks.json`.
   - **Viewer**: `fetch('data/tasks.json?t='+Date.now(),{cache:'no-store'})`, muat ulang otomatis tiap 2 menit. Bila gagal (misalnya file://), fallback ke `api.github.com/repos/{o}/{r}/contents/{path}?ref={b}` dengan Accept `application/vnd.github.raw+json`.
   - **Admin**: verifikasi token lewat `GET /repos/{o}/{r}` dan cek `permissions.push`. Baca via contents API (base64 dan `sha`). Simpan dengan `PUT` contents dengan debounce ±2,5 dtk, map `dirty` (id → task/null) dan flag `namesDirty`. Bila 409/422, ambil ulang lalu terapkan ulang `dirty`, coba lagi. Pesan commit ringkas, misalnya "Rencana survei: N perubahan". Peringatan `beforeunload` bila masih ada perubahan belum tersimpan. Polling 60 dtk bila tidak sedang menyimpan.
   - Encode/decode UTF-8 base64: `btoa(unescape(encodeURIComponent(s)))` / `decodeURIComponent(escape(atob(b)))`.
2. `toggle/put/del/setSt/resch/putNames`: hanya jalan bila `admin`.
3. Mode viewer:
   - `#planTitle` = "Lapisan peta" dan `#typeLbl` = "Tampilkan". Hint berisi info mode pantau.
   - `rowDay` menampilkan badge status dan teks catatan, tanpa tombol atau input.
   - Kolom Aksi di tabel lacak hanya untuk admin.
   - Teks `#mlayer` disesuaikan.
4. `save()` diganti unduhan biasa via `<a download>` + Blob URL (bukan `claude.use("downloads")`). Hapus kasus `'local'` di event handler, tambahkan `refresh` dan `logout`. Ganti blok boot `(async()=>{const C=window.claude…})()`.
5. Bangun `index.html`: ganti `__DATA__` dengan isi `data-kml.json`.
6. Buat file repo: `index.html`, `data/tasks.json` (`{"version":1,"names":["Personel 1","Personel 2","Personel 3"],"tasks":[]}`), `.nojekyll`, `README.md` (cara buat token fine-grained, aktifkan Pages: Settings → Pages → Deploy from branch main / root, cara masuk admin).
7. Uji lokal: mode viewer, admin (bila ada token uji), unduhan, tanpa error konsol. Lalu push ke repo dan aktifkan Pages.
