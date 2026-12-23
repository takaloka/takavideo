# Takaloka Studio sebagai artefak Claude

Folder ini berisi semua yang dibutuhkan untuk membangun dan memperbarui Studio yang berjalan sebagai artefak Claude, dari chat mana pun.

- Artefak Studio: https://claude.ai/artifact/6DatYWUFmCqLNygJTGx86V
- Slug: `2a3f80d0-55e2-4e73-b645-02f0c1c14bc2`

| File | Isi |
|---|---|
| `build.py` | Mengubah `editor.html` hasil `compile.py` menjadi halaman artefak: menyisipkan jembatan, menyesuaikan jalur worker dan unduhan, dan membuka `window.__studio`. Berhenti bila `editor.html` lebih lama dari sumbernya. |
| `bridge.js` | Jembatan di dalam halaman. Menjawab `/project`, `/sample`, `/sample-check` dan `/browser` dari database dan aset artefak, karena artefak tidak punya server. |
| `dist/` | Hasil build. Tidak masuk git. |

## Membangun

```bash
python3 compile.py           # editor.html, dist/ worker, tes sintaks
node tests.mjs               # atau: bash check.sh
python3 artifact/build.py    # artifact/dist/index.html + noise-worker.js, noise-worklet.js, recognition.js, proxy-worker.js, mediabunny.mjs
```

## Memperbarui artefak

1. Ambil versi live dengan `list_files` atau `get_artifact` (slug di atas).
2. Kirim `artifact/dist/index.html` sebagai `index.html` dengan `publish_files`, memakai `base_version` dari langkah 1.
3. Kirim juga empat worker dan `mediabunny.mjs`, tapi hanya kalau isinya berubah atau belum ada di artefak. Biasanya cukup `index.html`.
4. Tab Studio yang sedang terbuka butuh sekitar 80–120 detik untuk memuat versi baru sebelum menjalankan perintah lagi.

## Data di database artefak

| Dokumen | Isi |
|---|---|
| `studio/proyek` | `{revision, project, by, updated}`: timeline lengkap (clips, tracks, markers, ar, media, master). Bila proyeknya melewati 230 KB, `project` berisi `null` dan `parts` berisi jumlah bagian. |
| `studio/proyek/<revision>/<i>` | `{text}`: potongan ke-`i` dari teks JSON proyek. Gabungkan semua bagian berurutan, lalu parse. |
| `studio/kunci-simpan`, `studio/kunci-perintah` | Kunci sementara (`acquire`) supaya hanya satu tab yang menyimpan atau menjalankan perintah. Jangan diisi manual. |
| `studio/perintah` | `{jobs:[{action, id, ...}]}`: antrean perintah dari Claude ke tab Studio yang terbuka. |
| `hasil/<id>` | Hasil satu perintah: `state`, `detail`, dan `image` (aset JPEG) atau `audio` (WAV 16 kHz base64). |
| `analisis/<key>` | Sampel visual per sumber dari `scan_source`. |

Aturan menulis proyek:
- Selalu baca `studio/proyek` terbaru dulu, lalu tulis dengan `ifVersion`.
- Pertahankan suntingan dan penghapusan yang dibuat pengguna.
- Ganti `revision` dan isi `by: "claude"`.
- Satu dokumen maksimal 256 KiB. Untuk proyek besar, tulis semua bagian di bawah `revision` baru dulu, baru dokumen utamanya. `local/artifact.mjs` menyiapkan berkasnya.
- Alat database Claude tidak ikut memakai kunci tab. Kalau tab Studio sedang menyimpan pada saat yang persis sama, baca ulang setelah menulis dan pastikan `revision` masih milikmu.

## Perintah ke Studio (`studio/perintah`)

Aksi yang diizinkan (`ALLOWED` di `bridge.js`):
`import, frame, review_frames, listen, scan_source, play, pause, seek, fit, zoom, undo, redo, beats, freeze, select_clip, select_left, select_right, browser_info, export_probe, export_check`.

- `frame` `{time}` mengambil gambar pratinjau di waktu itu.
- `browser_info` melaporkan media yang tersedia, GPU, dan waktu gambar per frame saat terakhir diputar.
- `export_probe` `{step}` menggambar timeline di resolusi ekspor tanpa merekam, lalu melaporkan biaya per klip, teks dan efek.
- `export_check` membandingkan frame dari pembaca ekspor dengan frame hasil seek `<video>`. Pakai ini untuk memeriksa file kamera baru.
- `import` `{url:'/_blob/..', name, type}` mengambil aset artefak dan mengimpornya ke Studio.

Perintah hanya dijalankan oleh tab Studio yang sedang terbuka dan aktif.

## Yang perlu diingat

- **File media disimpan di browser** tempat file itu diimpor (IndexedDB), bukan di artefak. Di perangkat atau browser lain, proyeknya terbuka tapi footage-nya harus dihubungkan ulang.
- Ekspor MP4 dibuat frame demi frame (`frameExport.js`, `exportAudio.js`, `videoread.js`), termasuk WEBM dan redam bising. Perekam real time hanya cadangan, dan Studio menyebut alasannya saat memakainya.
- Transkripsi Whisper tidak bisa berjalan di dalam artefak (CSP), jadi dijalankan di ruang kerja Claude lalu hasilnya ditulis ke proyek.

## AI director dan papan agen

Alat director (footage_index, plan_sequence, rakit, QC) dan papan agen bisa dipakai untuk proyek artefak lewat `local/artifact.mjs`: impor `studio/proyek`, jalankan alat secara lokal, lalu tulis kembali dengan `ifVersion`. Lihat `local/README.md`.

## Alur kerja

Kerjakan di branch lokal, uji dulu (tes, Playwright, lalu perintah `frame`, `browser_info` atau `export_check` di tab pengguna), baru buka PR setelah pengguna setuju. Merge adalah keputusan pengguna.
