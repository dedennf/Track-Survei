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

## Vercel
- Pengguna minta deploy di Vercel. Container ini tidak bisa menjangkau api.vercel.com, jadi deploy lewat import repo di dashboard Vercel (README bagian 1a).
- Di luar `*.github.io`, viewer membaca data via GitHub API (default `dedennf/Track-Survei@main`), lalu fallback ke file hasil deploy. `vercel.json` melewati deploy bila commit hanya mengubah `data/tasks.json`.

## Pekerjaan berikutnya
1. Merge branch kerja ke `main` (atau pilih branch itu sebagai sumber Pages).
2. Import repo di https://vercel.com/new (Framework: Other), lalu Deploy.
3. Pengguna membuat token fine-grained dan uji masuk admin di link Vercel.
