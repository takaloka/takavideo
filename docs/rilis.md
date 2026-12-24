# Rilis

Satu basis kode dipakai di tiga tempat. Setiap merge ke `main` harus sampai ke ketiganya dengan cap build yang sama.

| Target | Isinya | Cara memperbarui | Cara cek versinya |
|---|---|---|---|
| Artefak Claude | `artifact/dist/` dari `python3 artifact/build.py` | Diperbarui oleh Claude setelah merge, dengan label `main <commit>` | `const BUILD` di halaman artefak, atau `browser_info.build` |
| Server lokal | `worker/index.js` | `git pull` lalu jalankan ulang `npm run local` | `node scripts/versions.mjs http://127.0.0.1:<port>` |
| Aplikasi ChatGPT | `worker/index.js` di Cloudflare | Otomatis lewat `.github/workflows/deploy.yml` setelah `check` lulus, bila `wrangler.toml` dan secret tersedia | `node scripts/versions.mjs <url worker>` atau `GET /version` |

## Cap build
`compile.py` menghitung `BUILD`, yaitu 12 karakter pertama SHA-256 dari kode yang dikirim (editor dan server). Cap ini hanya berubah kalau kode yang dikirim berubah, jadi `worker/index.js` tetap bisa dibangun ulang dengan hasil yang sama. Cap terlihat di:
- `GET /version`, berisi `{"build":"…"}`;
- MCP `initialize`, sebagai `serverInfo.version = "2.1+<build>"`;
- `control_studio browser_info`, sebagai `build`.

## Checklist per merge
1. CI `check` hijau (`bash check.sh` plus cek browser).
2. `worker/index.js` sudah dibangun ulang dan ikut di-commit. CI menolak kalau belum.
3. Artefak diperbarui dari `main`.
4. Worker di-deploy (otomatis kalau workflow `deploy` aktif).
5. `node scripts/versions.mjs <url worker> <url lokal>` menunjukkan semua `same`.

## Satu sumber nama
Nama transisi, animasi, efek dan masker hanya ditulis di `catalog.js`. Menu editor, cek server, validasi AI dan teks tool membacanya dari sana. Untuk menambah nama: tulis di `catalog.js`, lalu beri perilakunya (renderer, tune, teks di `abilities.js`, grup pustaka). `tests.mjs` gagal sampai semua tempat itu mengenal nama barunya.

## Kode bayangan
Bagian `updated.html` yang diganti modul saat build (`playback.py`, fungsi `span()`) hanya berisi penunjuk `Bayangan:`. Edit modulnya, bukan salinan di HTML. Tes menjaga bagian itu tetap kosong.

## Mengaktifkan deploy otomatis ke Cloudflare
1. Tambahkan `wrangler.toml` milik worker ChatGPT ke repo (nama worker, `main = "worker/index.js"`, binding R2 `BUCKET`, serta route atau domain yang dipakai sekarang).
2. Di Settings → Secrets and variables → Actions, tambahkan secret `CLOUDFLARE_API_TOKEN` (izin *Edit Cloudflare Workers*) dan `CLOUDFLARE_ACCOUNT_ID`, serta variable `WORKER_URL` (alamat worker, untuk cek `/version` setelah deploy).
