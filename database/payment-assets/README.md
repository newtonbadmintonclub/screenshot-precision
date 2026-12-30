# QRIS GoPay Merchant Newton Badminton Club

Artefak QRIS asli dari Pemilik, diverifikasi dengan pemindai lokal.

- Merchant: Newton Badminton Club
- NMID: ID1026677556932
- QRIS statis (01=11), IDR (53=360), negara ID, tanpa nominal tetap.
- CRC16-CCITT cocok dengan payload asli.
- File newton-gopay-merchant.webp adalah gambar asli tanpa perubahan; gopay-static-verified.txt adalah payload yang dipindai, tanpa perubahan kecuali newline akhir.

## Staging
Jangan melakukan pembayaran nyata. Web dan Expo menggunakan status booking QRIS simulasi, tanpa menampilkan QRIS asli.
Staging mobile-api menggunakan database omezqvllcreewpcguftp. Booking transfer yang sudah ada tetap memakai alur lama.

## Sebelum production
Verifikasikan tujuan QRIS menggunakan aplikasi pembayaran resmi. Siapkan klaim bukti/ref transaksi unik dari Pemain yang diikat ke booking dan data ledger; Admin wajib mencocokkan transaksi berhasil di GoPay Merchant, termasuk nominal dan waktu, sebelum konfirmasi. Siapkan rekonsiliasi pembayaran terlambat, ganda, atau dibatalkan. Uji integrasi end-to-end dengan staging. Baru setelah persetujuan aktifkan QRIS asli dan migrasi backend di production. Jangan tampilkan QRIS asli pada staging atau mengirim pembayaran nyata untuk simulasi.
