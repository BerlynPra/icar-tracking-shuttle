# Verifikasi prototipe iCar Track

Tanggal pemeriksaan 17 November 2026. Pemeriksaan menggunakan Node.js 24.18.0, SQLite lokal, serta browser yang membuka `http://localhost:4173`.

## Hasil otomatis

`npm run build` berhasil menghasilkan aplikasi produksi. `npm test` berhasil menjalankan 14 pengujian dengan 14 lulus, 0 gagal, dan 0 dilewati. Seluruh database pengujian dipisahkan dari database aplikasi.

| Area | Pemeriksaan |
| --- | --- |
| Autentikasi | Login benar diterima, kata sandi salah ditolak, halaman admin memerlukan sesi, logout membatalkan sesi |
| Hak akses | Operator dapat mengatur simulasi. Analis tidak dapat mengubahnya. Operator tidak dapat menambahkan master kendaraan |
| Pemisahan kampus | Admin kampus pertama tidak dapat membaca dashboard kampus baru. Admin platform dapat membuat kampus, halte, rute, kendaraan, dan perjalanan di kampus baru |
| Kendaraan | Penambahan dan penyuntingan tersimpan. Kode ganda ditolak. Hasil perubahan dapat dibaca dari koneksi database lain |
| Perangkat | Token sumber GPS diterima, token keliru ditolak, dan kredensial tidak disertakan dalam DTO dashboard |
| Telemetri | Retry identik idempoten, ID sama dengan isi berbeda ditolak, waktu di luar toleransi ditolak |
| Kualitas data | Hitungan melebihi kapasitas disimpan sebagai suspect. GPS dengan akurasi buruk tidak dianggap posisi terkini |
| Kebaruan | Pengukuran terlambat tidak menimpa posisi lebih baru. Putus koneksi mempertahankan perjalanan aktif, sementara okupansi dan ETA lama tidak dianggap tersedia |
| Simulasi | Jeda menghentikan kemajuan posisi sambil menjaga kiriman data |
| Riwayat | Kapasitas dan nama halte pada perjalanan mempertahankan snapshot. Satu kendaraan tidak dapat mempunyai dua perjalanan aktif |
| Versi rute | Versi terpublikasi tidak dapat ditimpa. Publikasi versi baru mempertahankan versi perjalanan yang sedang berlangsung |
| Penghentian awal | Perjalanan yang diakhiri sebelum seluruh halte dikunjungi tidak dihitung sebagai putaran selesai |
| Integritas | Relasi lintas kampus, pemasangan sumber sejenis yang bertumpang tindih, serta foreign key diuji |
| Analisis | Data contoh menghasilkan 8 putaran, rata-rata 18 menit, okupansi sekitar 60 persen, dan galat absolut ETA rata-rata 1,5 menit dari 24 prediksi |

## Pemeriksaan browser

- Halaman mahasiswa menampilkan peta, posisi bergerak, daftar armada, informasi kapasitas, kendaraan penuh, dan sumber yang terputus.
- Tombol POV memindahkan tampilan mahasiswa ke login pengelola dan kembali lagi.
- Login demo admin membuka dashboard. Pemeriksaan navigasi mencakup ringkasan, armada, rute, perjalanan, perangkat, analisis, dan anggota.
- Studio simulasi dapat diakses. Mengaktifkan skenario penuh mengubah Kendaraan 1 menjadi penuh. Skenario normal kemudian dikembalikan.
- Draf Rute Simulasi B dapat diubah urutannya dan disimpan. Urutan dikembalikan ke urutan awal setelah pengujian.
- Formulir kendaraan dapat dibuka dan disimpan. Kapasitas demonstrasi dipertahankan 15 penumpang.
- Kendaraan 5 berhasil dimulai dari dashboard. Setelah server dimulai ulang, sesi login dan perjalanan tersebut masih tersedia. Penghentian awalnya tampil sebagai dibatalkan dalam riwayat. Tiga kendaraan awal tetap bertugas.
- Halte A menampilkan perkiraan kedatangan kendaraan, ketersediaan kursi, kendaraan penuh, dan status belum tersedia untuk sumber yang terputus.
- Ringkasan analisis berhasil diunduh sebagai CSV. Isi file diperiksa dan sesuai dengan indikator contoh yang ditampilkan.
- Tampilan mahasiswa diperiksa pada viewport ponsel 390 kali 844. Lebar halaman tidak melebihi viewport. Peta, navigasi bawah, dan detail kendaraan dapat digunakan. Ukuran browser dikembalikan setelah pemeriksaan.
- Pemeriksaan log browser terakhir tidak menemukan pesan error.

## Pratinjau

- [Mahasiswa desktop](mahasiswa-desktop.jpg)
- [Mahasiswa ponsel](mahasiswa-mobile.jpg)
- [Ringkasan pengelola](pengelola-ringkasan.jpg)
- [Analisis pengelola](pengelola-analisis.jpg)

## Batas pemeriksaan

Pengujian membuktikan fungsi perangkat lunak menggunakan data simulasi dan permintaan HTTP. Perangkat Arduino, GPS fisik, kamera, penghitungan orang dari gambar, penyalaan melalui kontak kendaraan, jaringan hotspot antarperangkat, serta rute resmi ITS belum diuji. Hasil contoh analisis tidak menggambarkan kinerja layanan ITS. Optimasi jumlah armada, lokasi halte, dan rute memerlukan pengumpulan data serta metode analisis berikutnya.
