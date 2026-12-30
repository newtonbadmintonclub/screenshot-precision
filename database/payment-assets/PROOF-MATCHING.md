# Pencocokan QRIS GoPay Merchant

Uji Pemilik pada 30 Desember 2026 menampilkan status berhasil di sisi bank dan selesai di sisi merchant. Jumlah bruto serta pendapatan bersih sama (Rp1.000 pada contoh); tarif MDR untuk transaksi berikutnya dapat berbeda. Referensi/RRN bank berbeda dari nomor transaksi GoPay. Merchant menampilkan waktu hingga menit WIB, sehingga pemeriksa mencocokkan menit, bank sumber, nominal bruto, NMID, penerima serta bukti klaim. Gunakan nomor transaksi GoPay dari riwayat resmi sebagai kunci unik. Jika lebih dari satu transaksi atau klaim cocok dan tidak dapat dibedakan, tunda verifikasi. Jangan menyalin PAN/rekening ke log, repo atau data uji. Bukti gambar hanya di Storage privat. Tidak ada pencairan ataupun refund otomatis.

Staging menggunakan bukti sintetis. Produksi tetap dinonaktifkan; sebelum peluncuran, uji pembayaran nyata sesuai persetujuan, proses rekonsiliasi pembayaran setelah kedaluwarsa/pembatalan, dan SOP refund.
