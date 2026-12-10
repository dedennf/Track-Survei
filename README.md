# Rencana survei foto udara Kaltim

Dashboard rencana dan progres survei foto udara AOI PT. Agri Eastborneo Ken: jadwal harian per personel, peta kerja (PNG), CSV, teks WhatsApp, dan pelacakan rencana yang terlaksana dan yang tidak.

- **Pantau (siapa saja):** https://dedennf.github.io/Track-Survei/ tanpa login. Data dimuat ulang otomatis tiap 2 menit.
- **Ubah (admin saja):** tombol **Masuk admin** di header, memakai token GitHub.

> Repo dan Pages ini publik: koordinat titik dan nama personel bisa dilihat siapa pun yang punya link.

## Isi repo

| File | Fungsi |
|---|---|
| `index.html` | Aplikasi (geometri KML sudah tertanam) |
| `data/tasks.json` | Data rencana: nama personel dan semua tugas, satu tugas per baris |
| `gh-template-WIP.html` | Template sumber `index.html` (placeholder `__DATA__`) |
| `data-kml.json` | Geometri hasil konversi dari `SURVEI PLAN_KALTIM_REVISI.kml` |
| `.nojekyll` | Agar GitHub Pages menyajikan file apa adanya |

Membangun ulang `index.html` setelah mengubah template: ganti `__DATA__` di `gh-template-WIP.html` dengan isi `data-kml.json`.

## 1. Aktifkan GitHub Pages (sekali saja)

1. Buka repo di GitHub, **Settings → Pages**.
2. **Source:** *Deploy from a branch*. **Branch:** `main`, folder `/ (root)`. Klik **Save**.
3. Tunggu 1–2 menit, lalu buka https://dedennf.github.io/Track-Survei/.

## 2. Buat token admin (fine-grained)

1. GitHub → foto profil → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. **Repository access:** *Only select repositories*, pilih `Track-Survei`.
3. **Permissions → Repository permissions → Contents:** *Read and write*. (Metadata: Read-only otomatis ikut.)
4. Atur masa berlaku (misalnya 90 hari), klik **Generate token**, salin tokennya.

Jangan tempel token di chat, di file repo, atau di grup WhatsApp.

## 3. Masuk sebagai admin

1. Buka halaman Pages, klik **Masuk admin**.
2. Akun `dedennf`, repo `Track-Survei`, branch `main` sudah terisi otomatis. Tempel token.
3. Centang **Ingat di browser ini** hanya di perangkat pribadi. Tanpa centang, token hilang saat tab ditutup.
4. Setiap perubahan disimpan otomatis ke `data/tasks.json` sebagai commit (sekitar 2,5 detik setelah perubahan terakhir). Status di header: kuning = menunggu disimpan, hijau = tersimpan, merah = gagal (dicoba ulang otomatis).

Catatan:
- Halaman pantau membaca file dari GitHub Pages, yang butuh sekitar 1 menit untuk memperbarui setelah commit. Tombol **Muat ulang** mengambil data terbaru.
- Bila dua admin menyimpan bersamaan, aplikasi mengambil versi terbaru lalu menerapkan ulang perubahannya sendiri.
- **Keluar admin** menghapus token dari browser.
