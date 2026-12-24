# Editor video

Studio memakai tema gelap dengan warna aksen untuk menunjukkan pilihan dan fokus. Ukuran desktop mengikuti `tokens.css`. Perangkat sentuh memakai area tekan yang lebih besar.

## Prinsip

- **Minimalis.** Gunakan ikon untuk alat yang mudah dikenali dan label singkat untuk tindakan seperti Impor.
- **Satu sumber ukuran.** Setiap angka di UI berasal dari token di sini. Jangan mengarang ukuran baru; kalau perlu ukuran baru, tambahkan dulu tokennya.
- **Satu komponen per fungsi.** Tombol ikon, bilah melayang, popover, toast, klip. Fitur baru memakai salah satunya, bukan membuat gaya sendiri.
- **Warna punya arti.** `clip` = sesuatu di timeline. `clip-text` = teks. `marker` = penanda. `muted-track` = suara mati. Jangan pakai warna untuk hiasan.

## Ikon

- Kanvas `24 × 24`, garis `1.7` (`icon-stroke`), `fill="none"`, `stroke="currentColor"`, ujung dan sudut garis membulat (`round`).
- Bentuk mengisi area tengah **kira-kira 16 × 16 sampai 18 × 18** (koordinat 3–21). Ikon yang lebih kecil terlihat tipis, yang lebih besar terlihat tebal; keduanya salah.
- Bentuk diletakkan di tengah kanvas, tidak menempel ke satu sisi.
- Hanya `play`, `pause` dan titik tiga yang terisi penuh.
- Ikon toolbar, bilah melayang dan menu memakai `--icon` (16px, 18px di layar sentuh).
- Warna: `ink-muted` saat diam, `ink` saat disorot atau aktif, opasitas 0,3 saat nonaktif.
- File ikon di grup **Icons** memakai warna tetap (`#9c9a92`) agar terlihat di halaman ini; di kode, ganti dengan `currentColor`.

## Komponen

| Komponen | Ukuran | Bentuk |
| --- | --- | --- |
| Tombol ikon | `icon-button` (28px), `icon-button-compact` (28px) | latar transparan saat diam |
| Tombol aksi | `action-height` (26px), `action-inset` (8px per sisi) | gunakan `studioAction` |
| Label dan angka | 11px | gunakan `panel-label` dan `panel-number` |
| Popover | lebar 200–220px | `surface-raised`, tepi `border`, `radius-xl`, `shadow-pop`, baris `menu-row` |
| Toast | satu baris teks, di tengah bawah pratinjau | sama dengan bilah melayang |
| Klip timeline | `clip-height` di jalur `track-height` | `radius-sm`, gagang 10px di kiri-kanan |

Di bawah 640px bilah klip hanya satu baris (volume, laju, sesuaikan, pangkas, Lainnya), dan Properti tampil sebagai panel bawah (`body.sheet`). Klip efek dan grafik membuka panel itu sendiri.

Gunakan `bundle.css` dan `controls.css` bersama. Ubah ukuran terpusat di `tokens.css`. Pastikan satu tombol Impor tetap tersedia saat daftar kosong maupun berisi.

## Daftar cek sebelum UI diperbarui

1. Setiap ukuran, warna, sudut dan jarak berasal dari token di atas.
2. Ambil tangkapan layar setiap baris toolbar dari dekat (2×) dengan semua tombol aktif; bandingkan ukuran ikon berdampingan.
3. Cek di lebar 1100px dan 400px: tidak ada yang turun baris, terpotong, atau menumpuk.
4. Elemen baru dibandingkan dengan komponen yang sudah ada: tinggi, sudut, warna, huruf harus sama.
5. Fokus keyboard selalu garis `clip` 2px, bukan warna lain.
6. Tidak ada garis atau warna sorot kuning, biru terang atau ungu di luar token.

## Suara

Bahasa Indonesia santai dan singkat. Label kata kerja atau benda pendek ("Impor", "Teks", "Ekspor"). Pesan toast satu kalimat yang bilang apa yang terjadi dan apa yang bisa dilakukan ("Tersimpan sebagai video-20261219.mp4.").
