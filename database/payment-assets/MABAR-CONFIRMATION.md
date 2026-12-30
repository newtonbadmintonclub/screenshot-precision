# Pendaftaran Mabar tanpa tiket
- Status booking `confirmed` menjadi sumber daftar Pemain. QRIS pembayaran tetap dipakai, tetapi tidak ada QR tiket, E-Ticket atau pemindaian saat hadir. Presensi dikelola Admin dari daftar nama.
- Nama dan level hanya dapat dibaca Admin atau Pemain terkonfirmasi di sesi yang sama; pengunjung lain hanya melihat kuota. Kontak WhatsApp, bukti pembayaran dan referensi transaksi tidak dipublikasikan.
- Migration `newton_mabar_confirmation.sql` memperbarui pesan konfirmasi dari GoPay, transfer dan gateway lama, menambahkan fungsi roster, serta menjaga kontrak API Android lama. Tidak mengubah aturan verifikasi.
- Admin dapat membuka WhatsApp dengan pesan siap kirim setelah verifikasi. Klik membuka percakapan; Admin masih perlu menekan Kirim. Staging hanya menyediakan pratinjau. Tidak ada pengiriman otomatis WhatsApp, API tidak resmi atau klaim status terkirim.
- Notifikasi akun otomatis dibuat oleh RPC konfirmasi yang sudah ada; URL internal /tiket dipertahankan untuk kompatibilitas, label tampil Mabar Saya.
- Aplikasi Android yang sudah terpasang tetap versi lama sampai rilis baru.
