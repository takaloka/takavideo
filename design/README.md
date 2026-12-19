# Editor video

Editor video adalah aplikasi edit video di dalam Claude. Tampilannya harus terasa seperti bagian dari aplikasi Claude: gelap, hangat, tenang, hampir tanpa warna, dengan satu warna identitas biru muda (`clip`) yang hanya muncul di timeline. Semua kontrol berupa ikon garis kecil. Tidak ada tombol berlatar warna, gradien, emoji, atau bayangan di luar panel melayang.

## Prinsip

- **Minimalis.** Tombol hanya ikon. Teks muncul hanya bila ikon tidak cukup jelas (`16:9`, `1x`, `Biasa`).
- **Satu sumber ukuran.** Setiap angka di UI berasal dari token di sini. Jangan mengarang ukuran baru; kalau perlu ukuran baru, tambahkan dulu tokennya.
- **Satu komponen per fungsi.** Tombol ikon, bilah melayang, popover, toast, klip. Fitur baru memakai salah satunya, bukan membuat gaya sendiri.
- **Warna punya arti.** `clip` = sesuatu di timeline. `clip-text` = teks. `marker` = penanda. `muted-track` = suara mati. Jangan pakai warna untuk hiasan.

## Ikon

- Kanvas `24 × 24`, garis `1.7` (`icon-stroke`), `fill="none"`, `stroke="currentColor"`, ujung garis bawaan (tidak dibulatkan).
- Bentuk mengisi area tengah **kira-kira 16 × 16 sampai 18 × 18** (koordinat 3–21). Ikon yang lebih kecil terlihat tipis, yang lebih besar terlihat tebal; keduanya salah.
- Bentuk diletakkan di tengah kanvas, tidak menempel ke satu sisi.
- Hanya `play` dan `pause` yang terisi penuh.
- Ditampilkan `18px` di toolbar, `15px` di menu, `13px` di klip.
- Warna: `ink-muted` saat diam, `ink` saat disorot atau aktif, opasitas 0,3 saat nonaktif.
- File ikon di grup **Icons** memakai warna tetap (`#9c9a92`) agar terlihat di halaman ini; di kode, ganti dengan `currentColor`.

## Komponen

| Komponen | Ukuran | Bentuk |
| --- | --- | --- |
| Tombol ikon | `icon-button` (34px), di bilah melayang `icon-button-compact` (30px) | latar kosong, `radius-md`, hover `hover` |
| Toolbar | tinggi 34px, padding `space-5` | grup kiri, tengah (play + waktu), kanan; pemisah `border` setinggi `separator` |
| Bilah melayang | tinggi 30px + padding 3px | `surface-raised`, tepi `border`, `radius-lg`, `shadow-float`, satu baris, tidak boleh turun baris |
| Popover | lebar 200–220px | `surface-raised`, tepi `border`, `radius-xl`, `shadow-pop`, baris `menu-row` |
| Toast | satu baris teks, di tengah bawah pratinjau | sama dengan bilah melayang |
| Klip timeline | `clip-height` di jalur `track-height` | `radius-sm`, gagang 10px di kiri-kanan |

Gaya CSS setiap komponen ada di `components/bundle.css` (kelas `ev-…`). Salin aturan itu apa adanya ke editor, jangan menulis ulang dengan angka lain.

## Daftar cek sebelum UI diperbarui

1. Setiap ukuran, warna, sudut dan jarak berasal dari token di atas.
2. Ambil tangkapan layar setiap baris toolbar dari dekat (2×) dengan semua tombol aktif; bandingkan ukuran ikon berdampingan.
3. Cek di lebar 1100px dan 400px: tidak ada yang turun baris, terpotong, atau menumpuk.
4. Elemen baru dibandingkan dengan komponen yang sudah ada: tinggi, sudut, warna, huruf harus sama.
5. Fokus keyboard selalu garis `clip` 2px, bukan warna lain.
6. Tidak ada garis atau warna sorot kuning, biru terang atau ungu di luar token.

## Suara

Bahasa Indonesia santai dan singkat. Label kata kerja atau benda pendek ("Impor", "Teks", "Ekspor"). Pesan toast satu kalimat yang bilang apa yang terjadi dan apa yang bisa dilakukan ("Tersimpan sebagai video-20261219.mp4.").
