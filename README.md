# Takaloka Studio

Editor video di browser. Satu basis kode dipakai di tiga tempat: Cloudflare Worker (aplikasi ChatGPT dan MCP), artefak Claude, dan server lokal.

| Perintah | Fungsi |
|---|---|
| `python3 compile.py` | Merakit `editor.html` dan `worker/index.js`. Jalankan setelah mengubah sumber, lalu commit `worker/index.js`. |
| `npm run check` | Rakit, periksa sintaks, dan jalankan semua tes Node. |
| `npm run check:browser` | Uji editor, render, dan ekspor di browser. Perlu Playwright, Chromium, Google Chrome, dan ffmpeg. |
| `npm run local` | Server lokal, lihat [local/README.md](local/README.md). |
| `python3 artifact/build.py` | Halaman artefak Claude, lihat [artifact/README.md](artifact/README.md). |
| `npm run versions -- <url>` | Bandingkan cap build checkout ini dengan worker atau server yang sedang berjalan. Lihat [docs/rilis.md](docs/rilis.md). |

`base.html`, `updated.html`, dan modul `.js` adalah sumber. Jangan mengedit `editor.html` atau `worker/index.js` langsung. Nama transisi, animasi, efek dan masker hanya ditulis di `catalog.js`. Alur rilis ke ketiga target dan checklist-nya ada di [docs/rilis.md](docs/rilis.md).
