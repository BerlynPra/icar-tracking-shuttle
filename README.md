# iCar Track

Prototipe website untuk membantu mahasiswa melihat kendaraan kampus dan membantu pengelola memantau operasinya. Dibuat untuk proyek Kewirausahaan Berbasis Teknologi. Aplikasi berjalan di komputer lokal dan menggunakan SQLite untuk menyimpan data.

## Mulai menggunakan

Cara paling mudah di Windows adalah membuka **Jalankan I-Car.cmd**. Tunggu sampai terminal menampilkan `http://localhost:4173`, lalu buka alamat tersebut. Biarkan terminal tetap terbuka selama aplikasi digunakan. Tekan **Ctrl+C** untuk menghentikan server.

Node.js minimal 22.13 diperlukan. Versi yang dipakai dalam pengembangan ini adalah Node.js 24.18.0. Koneksi internet diperlukan jika dependensi belum terpasang. Setelah instalasi dan build, aplikasi beserta peta ilustrasinya dapat digunakan tanpa layanan peta daring.

Alternatif melalui terminal pada folder ini:

```powershell
npm ci
npm run build
npm start
```

Jika `node_modules` sudah tersedia, cukup jalankan dua perintah terakhir. Untuk mengembangkan kode dengan pembaruan frontend otomatis:

```powershell
npm run dev
```

Mode pengembangan dan mode biasa memakai port dan database yang sama. Jalankan salah satunya saja. Jika port sudah dipakai, gunakan server yang telah berjalan atau tetapkan port berbeda, misalnya `$env:PORT='4174'` sebelum `npm start`.

## Akun demonstrasi

Halaman mahasiswa terbuka tanpa login. Klik **Pengelola** untuk masuk. Tombol akun demo mengisikan email dan kata sandi. Klik **Masuk ke dashboard** untuk membuat sesi login.

| Peran | Email | Kata sandi |
| --- | --- | --- |
| Admin kampus | admin@icar.local | ICarDemo2026! |
| Operator | operator@icar.local | ICarDemo2026! |
| Analis | analis@icar.local | ICarDemo2026! |
| Admin platform | platform@icar.local | ICarDemo2026! |

Admin kampus mengatur kendaraan, rute, halte, perangkat, dan anggota kampusnya. Operator menjalankan perjalanan dan studio simulasi. Analis membaca dashboard serta analisis. Admin platform juga dapat menambahkan kampus. Pembatasan tindakan diperiksa oleh server.

## Fitur yang dapat dicoba

**Mahasiswa**

- Peta interaktif dengan posisi kendaraan yang bergerak, halte, dan lintasan simulasi.
- Daftar kendaraan bertugas, pencarian, dan filter ruang tersedia, penuh, serta koneksi terputus.
- Detail kendaraan, estimasi kedatangan, jumlah penumpang, kapasitas, dan waktu pembaruan data.
- Halaman rute dan halte dengan kendaraan yang diperkirakan tiba.
- Tampilan responsif untuk layar komputer dan ponsel.

**Pengelola**

- Ringkasan armada, kendaraan bertugas, perawatan, dan sumber yang tidak memperbarui data.
- Penambahan dan penyuntingan kendaraan. Kendaraan dapat diarsipkan setelah perjalanannya berakhir.
- Master halte, penyusunan urutan rute, penyimpanan draf, dan publikasi versi rute baru.
- Perjalanan aktif, memulai dan mengakhiri perjalanan, serta riwayat putaran.
- Pemasangan sumber GPS dan penghitung penumpang. Kunci integrasi hanya ditampilkan sekali.
- Pengelolaan anggota, peran, dan status keanggotaan.
- Analisis okupansi, durasi putaran, galat ETA, dan unduhan ringkasan CSV.

## Skenario demonstrasi

Saat database pertama kali dibuat, terdapat lima kendaraan dengan kapasitas asumsi 15 penumpang. Tiga kendaraan sedang bertugas. Kendaraan 2 penuh. Kendaraan 3 sengaja dibuat terputus. Kendaraan 4 dalam perawatan. Kendaraan 5 siap ditugaskan.

1. Buka tampilan mahasiswa, lalu klik kendaraan di peta atau daftar.
2. Masuk sebagai admin atau operator dan buka **Studio simulasi**.
3. Gunakan **Penuh** untuk melihat indikator kendaraan penuh. **Normal** mengembalikan hitungan otomatis dan menyambungkan sumber data kembali.
4. Gunakan **Putus koneksi**. Setelah sekitar 18 detik posisi dinyatakan tidak terkini. Setelah sekitar 24 detik okupansi tidak lagi dianggap tersedia. Status perjalanan tetap bertugas.
5. Masukkan hitungan melebihi kapasitas. Pengukuran disimpan untuk pemeriksaan, sedangkan tampilan tidak menganggapnya hitungan valid.
6. Gunakan **Jeda** untuk menghentikan pergerakan. Kiriman sumber data tetap berlangsung sehingga jeda gerak tidak dianggap putus koneksi. Estimasi kedatangan ditangguhkan selama jeda.
7. Di menu rute, buat versi baru dan ubah urutan halte. Perjalanan aktif mempertahankan versi lama sampai putarannya selesai. Putaran simulasi berikutnya memakai versi terbaru yang dipublikasikan.
8. Di menu perjalanan, mulai kendaraan 5, lalu akhiri perjalanannya. Riwayat tetap tersimpan. Penghentian sebelum seluruh halte dikunjungi dicatat sebagai dibatalkan, sehingga tidak dihitung sebagai putaran selesai.

Kecepatan awal 3 kali waktu acuan. Rute contoh berdurasi acuan sekitar 18 menit sehingga satu putaran simulasi memerlukan sekitar 6 menit nyata. Nilai ini merupakan pengaturan demonstrasi.

## Data dan perhitungan

Semua kendaraan, lokasi, rute, halte, hitungan penumpang, serta riwayat awal merupakan **data simulasi**. Peta dibuat sebagai ilustrasi kampus dan tidak mengklaim menggambarkan lintasan resmi ITS. Kapasitas awal 15 merupakan asumsi yang dapat diubah.

Database awal juga memuat delapan putaran contoh pada hari sebelum database pertama kali dibuat. Dengan memilih tanggal yang sesuai, contoh tersebut menghasilkan durasi rata-rata 18 menit, okupansi rata-rata 60 persen dari 24 sampel, dan galat absolut ETA rata-rata 1,5 menit dari 24 prediksi. Jika aplikasi dibuka beberapa hari kemudian, pilih periode 7 hari untuk melihat data contoh yang masih tercakup. Data hari ini bertambah selama simulator berjalan.

- **Bertugas** berarti mempunyai perjalanan aktif. Putus koneksi tidak otomatis mengakhiri perjalanan.
- **Koneksi GPS** menggunakan umur waktu pengukuran, waktu diterima server, dan status kualitas GPS.
- **Okupansi** menggunakan pengukuran valid terbaru dari perjalanan aktif. Data lama atau hitungan melebihi kapasitas ditampilkan sebagai belum tersedia.
- **Kapasitas perjalanan** disalin dari master kendaraan saat perjalanan dimulai. Perubahan kapasitas master berlaku untuk perjalanan berikutnya.
- **ETA awal** memakai kemajuan posisi pada lintasan dan durasi acuan rute. Pada simulasi, waktu disesuaikan dengan kecepatan simulator. Ini merupakan model awal yang perlu dikalibrasi menggunakan data perjalanan nyata.
- **Rata-rata okupansi** adalah rata-rata persentase kapasitas pada sampel valid. Ini bukan rata-rata berbobot waktu dan bukan jumlah penumpang unik.
- **Galat absolut ETA** membandingkan perkiraan tiba yang dibuat sebelum kedatangan dengan waktu tiba yang tercatat. Setiap prediksi yang memenuhi syarat menjadi satu sampel evaluasi.
- **Analisis operasional** saat ini mengolah perjalanan simulasi. Catatan evaluasi menyoroti jam keterisian tertinggi. Optimasi rute, kebutuhan armada, dan lokasi halte belum dihitung otomatis.

## Penyimpanan dan struktur

Database aplikasi berada di `data/icar.sqlite`. Data hanya diinisialisasi saat database belum memiliki kampus. Menutup dan membuka aplikasi tidak menghapus perubahan. Untuk membuat salinan, hentikan server lebih dahulu lalu salin folder `data`. Jangan menimpa atau menghapus database utama saat server masih berjalan.

```text
server/schema.sql       Struktur SQLite berdasarkan 15 entitas ERD
server/store.mjs        Penyimpanan, validasi telemetri, dan data awal
server/service.mjs      Simulator, snapshot, ETA, dan perhitungan analisis
server/index.mjs        HTTP server, autentikasi, hak akses, dan API
src/App.jsx             Sesi login, navigasi POV, dan studio simulasi
src/student.jsx         Tampilan mahasiswa
src/admin.jsx           Dashboard dan pengelolaan data
src/ui.jsx              Komponen bersama dan peta interaktif
src/styles.css          Tampilan desktop dan responsif
tests/                  Pengujian model dan API dengan database terpisah
docs/INTEGRASI.md        Kontrak GPS dan penghitung penumpang
qa/                     Catatan verifikasi prototipe
```

Lima belas entitas utama dipertahankan dari rancangan ERD. Tabel `sessions`, `app_settings`, dan `sim_vehicle_state` ditambahkan untuk kebutuhan teknis prototipe. Riwayat GPS dan okupansi dipisahkan. Perangkat dihubungkan ke kendaraan melalui periode pemasangan. Versi rute dan kapasitas perjalanan disimpan sebagai snapshot.

## Integrasi perangkat berikutnya

Kontrak `POST /api/telemetry` sudah tersedia untuk sumber GPS dan hitungan penumpang. Simulator memakai fungsi validasi dan penyimpanan yang sama. Contoh payload dan prosedur pemasangan terdapat di [panduan integrasi](docs/INTEGRASI.md).

Prototipe ini belum terhubung dengan Arduino, modul GPS fisik, atau kamera. Deteksi orang dari gambar belum diimplementasikan. Sumber okupansi mengirim angka hasil hitungan, bukan gambar kamera. Penyalaan otomatis mengikuti kontak kendaraan, pengiriman melalui Wi-Fi atau hotspot, serta pengujian akurasi harus dikerjakan pada tahap perangkat. Untuk saat ini perjalanan dimulai dari dashboard.

Server sengaja mendengarkan `127.0.0.1`. Akun demo, konfigurasi jaringan, dan pengamanan versi lokal ini perlu diganti sebelum penggunaan nyata. Ini merupakan prototipe untuk demonstrasi dan pengembangan, belum sistem produksi.

## Pengujian

```powershell
npm test
npm run build
```

Pengujian otomatis memakai database sementara yang terpisah dari `data/icar.sqlite`. Skenario mencakup autentikasi, hak akses, penyimpanan kendaraan, token perangkat, telemetri berulang, kualitas hitungan, kebaruan data, pemisahan kampus, versi rute, serta perhitungan contoh analisis. Lihat [catatan verifikasi](qa/VERIFIKASI.md) untuk pemeriksaan browser.

Dokumentasi teknis yang mendasari implementasi menggunakan [Node.js SQLite](https://nodejs.org/api/sqlite.html), [React](https://react.dev/learn), dan [Vite](https://vite.dev/guide/).
