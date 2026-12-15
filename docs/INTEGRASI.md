# Kontrak integrasi sumber data

Tujuannya adalah mempertahankan format data ketika simulator nantinya diganti perangkat fisik. Endpoint sudah berjalan dan diuji dengan permintaan HTTP. Keberhasilan pengiriman dari perangkat fisik masih harus diuji.

## Menyiapkan perangkat

1. Masuk sebagai admin kampus. Akhiri perjalanan kendaraan yang akan dipasangi sumber baru.
2. Buka **Perangkat** lalu **Pasang perangkat**. Pilih kendaraan, jenis GPS atau penghitung penumpang, serta mode **Perangkat nyata**.
3. Salin bearer token yang ditampilkan satu kali. Setiap sumber memiliki token sendiri.
4. Untuk perjalanan mode perangkat nyata, pasang kedua jenis sumber dengan mode yang sama. Mulai perjalanan dari menu **Perjalanan**.
5. Kirim JSON melalui `POST /api/telemetry` dengan header `Authorization: Bearer TOKEN_PERANGKAT` dan `Content-Type: application/json`.

Identitas kendaraan dan kampus ditentukan oleh token serta periode pemasangan di server. Perangkat tidak perlu mengirim `vehicle_id`, `campus_id`, atau `trip_id`. Jangan menaruh token di URL atau kode frontend.

## Payload GPS

```json
{
  "event_id": "gps-icar01-20261117-000001",
  "recorded_at": "2026-11-17T10:00:00.000Z",
  "latitude": -7.2806,
  "longitude": 112.7901,
  "speed_mps": 3.1,
  "heading_deg": 75,
  "accuracy_m": 5
}
```

`event_id`, `recorded_at`, `latitude`, dan `longitude` wajib diisi. Tiga pengukuran lain dapat dihilangkan. Kecepatan dalam meter per detik, arah dalam derajat dari 0 sampai kurang dari 360, dan akurasi dalam meter. Akurasi di atas 100 meter ditandai sebagai data yang perlu diperiksa.

## Payload penghitung penumpang

```json
{
  "event_id": "occ-icar01-20261117-000001",
  "recorded_at": "2026-11-17T10:00:00.000Z",
  "raw_count": 9,
  "model_version": "counter-prototype-v1"
}
```

`event_id`, `recorded_at`, dan `raw_count` wajib diisi. Hitungan berupa bilangan bulat dari 0 sampai 1000. Hitungan di atas kapasitas tetap disimpan sebagai data mentah dengan kualitas `suspect`. Angka tersebut tidak langsung diterima sebagai okupansi valid. Penghitung sebaiknya menghitung jumlah penumpang di dalam kendaraan. Pengemudi atau petugas harus dikecualikan sesuai definisi kapasitas penumpang yang disepakati.

## Waktu dan pengiriman ulang

- Gunakan waktu ISO 8601. Contoh di atas menggunakan UTC. Untuk percobaan, ganti dengan waktu saat pengukuran dilakukan.
- Server menerima waktu paling lama 24 jam sebelum diterima dan paling jauh 30 detik ke depan. Waktu pengukuran harus berada dalam periode pemasangan perangkat.
- Gunakan ID pengukuran yang stabil. Jika permintaan gagal, kirim kembali dengan ID dan isi yang sama. Retry yang identik tidak menggandakan data. Penggunaan ID sama untuk isi berbeda menghasilkan HTTP 409.
- Data yang dikirim terlambat tetap disimpan pada waktu pengukurannya. Posisi terbaru dipilih berdasarkan waktu pengukuran, sehingga data lama tidak menimpa posisi yang lebih baru.
- GPS dan okupansi tidak harus mempunyai interval pengiriman yang sama. Simulator memakai sekitar 3 detik untuk GPS dan 6 detik untuk okupansi.

Contoh respons berhasil:

```json
{"id":"gps-icar01-20261117-000001","duplicate":false}
```

Percobaan dari PowerShell pada komputer yang menjalankan server:

```powershell
$icarToken = 'GANTI_DENGAN_TOKEN_PERANGKAT_GPS'
$icarPayload = @{
    event_id = [guid]::NewGuid().ToString()
    recorded_at = [DateTime]::UtcNow.ToString('o')
    latitude = -7.2806
    longitude = 112.7901
    accuracy_m = 5
} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri 'http://localhost:4173/api/telemetry' -Headers @{Authorization = "Bearer $icarToken"} -ContentType 'application/json' -Body $icarPayload
```

## Batas integrasi saat ini

Server lokal hanya menerima koneksi dari komputer ini. Arduino melalui Wi-Fi atau hotspot belum dapat langsung mengaksesnya dari perangkat lain. Tahap tersebut memerlukan pengaturan jaringan, alamat server, dan pengamanan yang sesuai saat perangkat sudah tersedia.

Penerimaan GPS dan okupansi sudah disiapkan. Deteksi gambar kamera, koneksi MQTT, pengukuran akurasi fisik, deteksi kontak kendaraan, dan peristiwa kedatangan halte dari GPS nyata belum diimplementasikan. Peristiwa halte dan riwayat evaluasi ETA pada simulator dibangkitkan oleh simulasi. Dashboard analisis saat ini sengaja hanya menghitung perjalanan simulasi. Penggunaan data nyata membutuhkan kalibrasi lintasan, durasi, geofence halte, serta pengujian kualitas sensor.
