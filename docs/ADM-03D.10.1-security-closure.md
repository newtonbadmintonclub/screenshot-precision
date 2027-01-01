# ADM-03D.10.1 — Kandidat security closure (belum di production)

Baseline main: c55b44d2fa6e2fe8203df09f1601aa45caa3fa97. Production project: urijsqkxagpmxxmfhwcv. APK: 1.0.1/code 5, commit bf14c4047f807c0ffb27353cf29adfe5d0fd9b56. 
Tidak ada persetujuan untuk migrasi baru, penggantian Edge Function, merge, atau deploy dalam tahap persiapan ini.

## Kandidat A — RPC
- `database/production/adm_03d10_1_rpc_private_candidate.sql`: 24 fungsi production, definisi/oid/grant lama dipertahankan, facade public INVOKER. Schema private wajib tidak terekspos PostgREST. Periksa daftar schema API di dashboard sebelum aplikasi. Uji REST asli setelah penerapan; staging hanya menguji SQL rollback, bukan HTTP production. Jalankan preflight inventory terbaru.
- Staging 23 fungsi actual, 11 rangkaian regresi lulus; fungsi order ke-24 diuji fixture transaksi, bukan data production. Skrip rollback (23 aktual staging) mengembalikan 23 definer dan menghapus schema baru; tidak menggunakan CASCADE.
- Warning public SECURITY DEFINER ditangani lewat pemindahan body; otorisasi bisnis asli tetap harus dijaga. Tidak membatalkan transaksi pembayaran maupun mengubah data. 
- Rollback khusus facade: `database/production/adm_03d10_1_rpc_private_rollback.sql`. Jika dependency baru menghalangi DROP RESTRICT, berhenti. Skema API cache PostgREST harus reload, dan tes web/mobile ulang.

## Kandidat B — OAuth refresh
Error scheduler berulang berasal dari regex literal backslash di autentikasi Bearer. Patch social-oauth dan helper dapat di-deploy terpisah setelah persetujuan, dengan verify_jwt tetap false untuk callback. Enam tes Node 24 dengan handler nyata dan mock DB/fetch lulus; tidak ada provider eksternal dipanggil. Uji log scheduler sesudah deploy; jangan refresh akun real secara manual, jangan mengaktifkan adapter publikasi.

## Kandidat C — Scheduler hardening (BLOCKED; JANGAN DEPLOY/ISI TOKEN)
Scheduler sekarang menerima project anon JWT dan tidak memiliki autentikasi worker khusus. Patch menggunakan token unik >=32 karakter di Vault & Edge secret, tidak ditaruh di Git. Jangan menambahkan secret atau deploy scheduler sebelum hak tabel pg_net diperbaiki oleh Supabase. Kedua tabel net dimiliki supabase_admin, PUBLIC punya hak. Uji REVOKE sebagai postgres staging gagal: hak efektif tetap ada. Production juga tidak punya grant option untuk privilege tersebut. Cron alter fixture lulus dengan rollback; full candidate ACL gagal. 
- Hubungi Supabase untuk mencabut grant PUBLIC pada net.http_request_queue dan net._http_response serta akses client efektif; pastikan fungsi alert lain tetap berfungsi. Jangan pindahkan/hapus ekstensi pg_net nonrelocatable.
- Setelah privilege benar-benar ditutup dan preflight lulus: siapkan secret identik (Vault newton_social_scheduler_token dan Edge SOCIAL_SCHEDULER_TOKEN) melalui kanal aman. Jangan print nilai. Pertahankan existing project URL dan anon key. Jalankan kandidat cron SQL (dengan guard fail closed) dan deploy scheduler with verify_jwt true secara terkoordinasi. Verifikasi missing/wrong header 401, cron terkendali tidak error, dan tidak ada publikasi eksternal. Jika gagal, jangan kembalikan akses PUBLIC ke request queue; hentikan worker dan rotasi token melalui persetujuan terpisah.
- Aktifkan kembali cron setelah pemulihan dengan persetujuan. Tidak ada data social production di staging, jadi uji mocked bukan integrasi provider.

## Residual 
- Password leaked protection hanya tersedia paket berbayar. Tidak upgrade.
- Extension pg_net di public: nonrelocatable, jangan drop/recreate tanpa rencana dan persetujuan.
- APK physical device, OAuth login, UI role-scoped production harus dikonfirmasi pengguna; staging SQL role tests lulus. Tidak mengubah role production untuk UAT.
- Backup/restore rehearsal dilewati berdasarkan keputusan sebelumnya. Semua perubahan staging di-ROLLBACK. 
- Tidak melakukan submit Play/App Store; tidak ada perubahan payment GoPay/Xendit.
