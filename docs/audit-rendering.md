# Audit performa Takaloka Studio

21 Desember 2026 · Basis lokal b31ee17 · Kandidat perbaikan lokal

## Kesimpulan

Beban gabungan melewati anggaran 33,3 ms pada target 30 fps dalam pengujian CPU. Selain beban filter, ada jeda ketika dekoder berpindah waktu. Optimasi lokal mengurangi keduanya. Hasil ini belum membuktikan kelancaran ekspor atau performa pada perangkat pengguna.

## Pengukuran

Chromium headless tanpa GPU, sumber sintetis VP8 640 × 360 24 fps, pratinjau awal 1280 × 720. Sepuluh potongan setengah detik dari satu video, masker lingkaran dengan feather 45%, Larut kabur 0,4 detik, dan Kabut sepanjang timeline. Tiga pengulangan per versi memakai waktu nyata dan requestAnimationFrame. Uji memakai render dan dekoder aplikasi dengan kontrol terpisah dari sinkronisasi server dan audio.

| Indikator | Awal | Perbaikan |
| --- | --- | --- |
| P95 jarak antarpanggilan gambar, ms | 168,1 / 154,4 / 153,1 | 45,4 / 39,6 / 29,4 |
| Puncak salinan pemutar | 8 | 4 |
| Render tertahan menunggu dekoder / total percobaan | 122 / 255 | 45 / 733 |
| Lebar saat diputar, piksel | 1280 | 1280 → 960 → 640 |
| Lebar setelah jeda, piksel | 1280 | 1280 |

P95 menggambarkan jeda yang panjang. Render tertahan berarti fungsi render mengembalikan false. Satu gambar sumber dapat digambar beberapa kali. Angka ini tidak menghitung frame unik ataupun frame hilang dalam berkas ekspor.

Uji terpisah pada gambar gradien 720p dengan pembacaan piksel sinkron dan resolusi tetap, median 22 iterasi setelah empat pemanasan. Masker statis turun dari 42,4 ke 4,7 ms, animasi kartu Kabut dari 19,6 ke 0,3 ms, dan kombinasi masker, Larut kabur serta Kabut dari 86,6 ke 51,3 ms. Kombinasi masih berat pada resolusi penuh. Pengurangan resolusi hanya berlaku untuk playback interaktif.

## Temuan dan tindakan

| Area | Temuan | Perubahan atau risiko |
| --- | --- | --- |
| Masker | Blur alpha diulang untuk geometri yang sama | Cache dua lapisan alpha, batas nominal 32 MiB. Bentuk, ukuran, lokasi, sudut, feather, dan resolusi masuk kunci. Masker bergerak masih perlu dihitung ulang. |
| Inspector | Input slider dan gerakan pointer bisa memicu banyak render sebelum layar berganti | Properti disimpan langsung, gambar digabung per siklus layar. |
| Katalog | Kartu kecil merender efek seukuran proyek | Resolusi mengikuti kartu. Animasi kartu berhenti menggambar selama playback dan ekspor. |
| Transisi | Salinan pemutar terus tertahan dan klip keluar bisa berada pada waktu yang salah saat seek mundur | Pertahankan kedua sisi transisi dan pramuat klip mendatang. Lepaskan salinan dan jalur audio yang tidak dipakai. Jumlahnya bergantung pada kepadatan klip. |
| Preview | Jam terus berjalan saat gambar terlambat | Skala adaptif 100%, 75%, 50%, pulih saat ringan atau dijeda. Batas 30 fps masih sesekali terlewati. |
| Chroma key dan warna | Pembacaan piksel di CPU untuk chroma key dan jalur cadangan grading. GPU tidak diuji di sini | Prioritaskan komposisi GPU tanpa pembacaan balik per lapisan. Bandingkan alpha dan warna dengan jalur CPU. |
| Audio dan ekspor | captureStream dan MediaRecorder merekam berdasarkan waktu nyata | Resolusi ekspor tetap. Belum tersedia jaminan setiap frame tersimpan. |

## Uji ulang

Simpan editor.html versi awal sebelum membangun perubahan. Jalankan bash check.sh, kemudian jalankan dua skrip dengan Python, Playwright, Chromium, dan FFmpeg. Variabel CHROMIUM dapat diisi lokasi executable.

    python scripts/check-compositor.py /tmp/old.html
    python scripts/bench-playback.py /tmp/old.html editor.html

49 checksum piksel RGBA cocok pada resolusi tetap. Cakupan meliputi enam masker normal dan terbalik, sepuluh transisi pada dua waktu, enam belas efek serta satu kombinasi chroma key, masker dan penyesuaian warna. Uji ini tidak memeriksa setiap frame sepanjang transisi.

## Kriteria sebelum rilis

1. Uji pada Mac dengan GPU aktif, termasuk sumber H.264 dan HEVC, 9:16 serta 16:9, masker bergerak, kecepatan berubah, beberapa lapisan, audio, seek mundur, undo dan proyek panjang. Ukur P95 interval tampilan dan frame video unik selama setidaknya 60 detik. Sasar P95 sekitar 33,3 ms untuk 30 fps, lalu periksa setiap jeda di atas 50 ms.
2. Periksa batas transisi. Saat ini kedua klip tidak selalu bergerak bersamaan karena sumber dibatasi pada titik potong. Gunakan bagian tambahan sumber hanya jika aman secara editorial. Jangan mengembalikan ucapan atau gambar yang sengaja dipangkas.
3. Pisahkan ekspor dari jam pemutaran. Dekode dan komposisi pada waktu n/fps, tunggu sumber siap, batasi antrean encoder, campur audio pada jam yang sama, lalu gabungkan audio dan video. Pertahankan jalur kompatibilitas sampai format keluaran tervalidasi.
4. Ekspor 60 detik pada 24 dan 30 fps. Verifikasi 1.440 dan 1.800 frame, timestamp meningkat, tidak ada pengulangan tak disengaja pada adegan bergerak dan selisih audio di awal serta akhir kurang dari satu frame. Uji juga tab kehilangan fokus.

## Pembaruan setelah audit awal

Jalur WebGL gagal mengompilasi shader karena nama variabel cast. Perubahan ke colorCast dan uji kompilasi kedua shader menutup kasus ini. Chroma key kini bisa diproses melalui GPU, dengan jalur CPU ketika WebGL tidak tersedia.

Ekspor memakai WebCodecs bila didukung. Waktu frame ditetapkan dari indeks gambar. Ekspor menunggu dekoder kedua sisi transisi dan membatasi antrean encoder. Audio dicampur pada 48 kHz. MP4 mengutamakan AAC dan memakai Opus jika AAC tidak tersedia dan browser menyatakan dukungan. WebM memakai VP8 dan Opus. Proyek panjang, sumber audio besar, reverse bersuara, pan, noise reduction, perubahan laju bersuara dan codec yang tidak tersedia masih dapat memakai MediaRecorder. Pada jalur itu, jangan pindahkan tab selama ekspor.

Uji sintetis WebM 720p selama 60 detik pada 24 fps menghasilkan 1.440 gambar dengan timestamp meningkat dan tanpa checksum berulang berurutan setelah gambar diperkecil ke 96 × 54. Uji MP4 720p 24 fps dua detik menghasilkan 48 gambar H.264 dengan Opus sepanjang 2,02 detik, termasuk padding encoder. Belum ada uji perangkat Mac fisik, AAC, atau semua kombinasi perangkat keras.

    python scripts/check-gpu.py
    python scripts/check-export.py

## Ekspor audio lanjutan

Pan, reverse, laju tetap, kurva dan redam bising kini dapat menggunakan ekspor per frame. Perubahan laju maju menggunakan jendela tumpang tindih yang dipandu waktu sumber dan disejajarkan di kedua kanal. Reverse mengikuti perubahan nada dari pemutar balik. RNNoise berjalan pada worker ekspor terpisah dengan kompensasi latensi model 960 sampel. Jika codec atau alokasi memori tidak mendukung, jalur kompatibilitas masih digunakan.

Uji sintetis meliputi nada 440 Hz pada 0,5×, 1,5×, 2× dan kurva, posisi pulsa dengan toleransi 40 ms, pembalikan urutan sampel, isolasi trim serta pemisahan kanal kiri dan kanan setelah pengodean WebM. Pada derau putih sintetis dua detik, RMS detik kedua turun sekitar 2,5 dB, 6,0 dB dan 15,5 dB pada intensitas 30%, 60% dan 100%. Ini tidak mengukur kejernihan ucapan manusia. Periksa rekaman asli untuk mendengar artefak, khususnya pada perubahan kecepatan ekstrem.

## Proxy, cache dan komposisi pratinjau

Saat editor menganggur, video yang sisi panjangnya melebihi 1920 piksel dan durasinya maksimal 240 detik masuk antrean proxy. Worker lokal mengubah sumber yang didukung menjadi WebM VP8 dengan sisi panjang 960 piksel dan mempertahankan trek audio utama dalam Opus. Proses dapat dijeda selama pemutaran atau ekspor. Batas penyimpanan proxy dalam sesi adalah 128 MiB. File asli tetap dipakai untuk analisis, jeda, reverse dan ekspor. Proxy tidak dikirim ke server atau dimasukkan ke cadangan proyek. Video HDR, transparan, format yang tidak dapat dikonversi, atau yang melebihi anggaran tetap memakai sumber asli. Browser yang hanya mengenali audio tidak dapat membuat proxy video.

Cache lapisan memuat maksimal lima gambar diam atau frame yang ditahan, dengan anggaran 24 MiB. Audio, keyframe aktif, grain, stabilisasi, video bergerak dan ekspor tidak memakai cache ini. Saat memungkinkan WebGL menggabungkan grading, roda warna dan alpha masker halus dalam satu pass pratinjau. Jalur terpisah tetap dipakai bila GPU tidak tersedia, saat dijeda, dan untuk ekspor.

Tes Chromium sintetis memakai MP4 H.264 3840 × 2160 dan WebM 2048 × 1152 dengan audio. Kedua proxy berukuran 960 × 540. Pada MP4 dua detik, durasi kontainer proxy 2,040 detik dan selisih onset audio di bawah 0,1 ms. Timeline menggunakan durasi sumber. Pengujian ini tidak mengukur drift proyek panjang. Decoder HEVC pada Chromium uji tidak menghasilkan gambar. Jalur penolakan impor diuji secara terpisah.

    python scripts/check-proxy.py /path/to/test-4k-with-tone.mp4
    python scripts/check-proxy.py /path/to/unsupported-hevc.mp4 --unsupported

## Sambungan video yang berurutan

Potongan yang menggunakan sumber dan trek sama, bergerak maju dan bersambung pada waktu sumber maupun timeline dapat berbagi decoder. Efek dan pengaturan tetap dievaluasi per klip. Saat tampilan statis identik, kedua sisi transisi dapat memakai ulang lapisan yang sama dalam satu frame. Potongan yang melompati waktu sumber, reverse atau berbeda trek tidak digabungkan.

Uji 10 potongan dengan masker, Larut kabur, dan Kabut, dua putaran per versi pada Chromium tanpa GPU. V52 memakai hingga empat pemutar tambahan dengan 38 dan 2 render tertahan. Kandidat baru memakai nol tambahan dan nol render tertahan dalam kedua putaran. Interval P95 mencapai 45,9 dan 32,6 ms, sehingga tidak ada jaminan 30 fps di semua perangkat. Hitungan tertahan berarti menunggu decoder, bukan jumlah frame ekspor yang hilang.

    python scripts/check-continuity.py
    python scripts/bench-playback.py /tmp/b52.html editor.html

## Pemeriksaan regresi v55

Jalankan setelah build dengan Chromium dan Playwright. Uji ekspor memerlukan ffmpeg dan ffprobe. Uji MP4 memerlukan encoder H.264.

    python3 scripts/check-stability.py
    python3 scripts/check-export.py
    CHECK_MP4=1 python3 scripts/check-export.py

Uji stabilitas membandingkan komposisi PNG transparan dalam keadaan jeda, putar, dan ekspor. Uji masker memeriksa alpha tepi linear dan mirror terhadap blur acuan pada 1% dan 32%. Uji audio membandingkan gain, keyframe, fade, dan perubahan arah audio pada klip dengan sambungan. Dua permintaan ekspor serentak harus menghasilkan satu berkas. Setelah simulasi kegagalan, ekspor berikutnya harus berhasil.
