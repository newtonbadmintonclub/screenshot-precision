# Verifikasi aplikasi Pemain

Hanya staging yang sudah menerima perubahan database. Urutan pemasangan untuk proyek baru setelah skema awal klub tersedia:

1. Terapkan mobile-player-activity.sql dan mobile-player-photo.sql sekali jika belum ada.
2. Terapkan mobile-match-results.sql. Pastikan publikasi supabase_realtime memuat public.notifications.
3. Pasang mobile-edge/index.ts sebagai Edge Function player-push pada proyek tujuan. Fungsi memvalidasi ID pekerjaan acak sekali pakai melalui RPC khusus service_role, sehingga gateway verify_jwt dinonaktifkan untuk fungsi ini. Jangan kirim kunci server ke Expo.
4. Ganti <PROJECT_REF> dalam mobile-push.sql dengan referensi proyek tujuan, lalu jalankan sekali. Pastikan pg_net dan pg_cron tersedia. Jangan menjalankan ulang pada staging.
5. Gunakan API dan Supabase dari lingkungan yang sama. Hubungkan build native ke proyek EAS dan kredensial FCM v1 atau APNs. Jika ID proyek tidak tersedia dari Constants.easConfig, tentukan EXPO_PUBLIC_EAS_PROJECT_ID saat build.
6. Di perangkat Android dan iOS, masuk dengan akun staging. Pada Akun → Notifikasi aktifkan notifikasi perangkat. Izin berlaku untuk sesi tersebut. Uji juga penolakan izin dan penonaktifan.
7. Di Admin, check-in Pemain dan buat jadwal. Pastikan Akun memperbarui jadwal saat terbuka. Kunci ponsel lalu pilih Mulai dan panggil Pemain. Pastikan pemberitahuan tiba. Simpan skor 21–18 lalu koreksi menjadi 17–18. Periksa kedua regu, riwayat dan persentase kemenangan. Pastikan Pemain di luar pertandingan tidak menerima pesan.
8. Periksa notifikasi booking dan pengingat menjelang sesi. Ulangi setelah keluar akun. Pengiriman saat ini memeriksa penerimaan oleh Expo, tanpa pelacakan tanda terima akhir atau percobaan ulang otomatis.
