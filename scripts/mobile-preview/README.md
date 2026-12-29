# API pratinjau Android Newton BC

Profil preview di expo/eas.json hanya memakai proyek Supabase staging. Kunci publishable bersifat publik. Jangan menaruh kunci server di aplikasi.

Setelah mengubah rute API, jalankan dari akar repositori:

```sh
bun run gen:api --check
node scripts/mobile-preview/build.mjs
node --test expo/tests/*.mjs
```

Pasang hasil .preview-edge/index.ts sebagai Edge Function mobile-api hanya di staging. Gateway menggunakan verify_jwt=false agar rute publik dan token asimetris bisa diterima. Autentikasi dilakukan oleh apiHandlers melalui pemeriksaan sesi klub. Jangan menambahkan handler privat yang melewati pemeriksaan tersebut. Webhook Xendit sengaja tidak disertakan.

Periksa GET /api/public/version dan /api/public/events di bawah URL API preview. Keduanya harus mengembalikan 200, sedangkan /api/public/profile tanpa sesi harus mengembalikan 401. Setelah itu jalankan build Android preview dengan direktori dasar expo. Jangan kirim build ini ke Play Store.
