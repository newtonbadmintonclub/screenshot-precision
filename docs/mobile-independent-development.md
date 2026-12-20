# Newton BC — Mobile independent development

## Branch dan batas keamanan
Seluruh perubahan tahap 1 ada di `feat/mobile-app-development`. Jangan merge ke main atau deploy production tanpa persetujuan pemilik. Vercel automatic deploy branch ini ditahan melalui vercel.json karena backend staging belum diprovision dan build tanpa konfigurasi staging dapat tetap mengarah ke production. Jangan gunakan preview backend lama untuk uji transaksi.

## Local / CI
- Node 24; Bun 1.3.14 untuk root website (lockfile v1), Bun 1.5.0 untuk Expo (lockfile v3). Jangan regenerate lockfile tanpa alasan.
- Dari root: `bun install --frozen-lockfile`, `bunx --no-install tsc --noEmit`, `bun run test`, `bun run build`.
- Dari expo/: `bun install --frozen-lockfile`, `bun run typecheck`, `bun run build`.
- Dari root: `node --test expo/tests/newton-config.test.mjs`. Tes murni tidak mengakses internet atau database.
- Salin expo/.env.example ke expo/.env.local lalu isi endpoint dan publishable key staging asli. Template memakai domain .invalid: tidak ada backend sungguhan.
- Dari expo/: `bun run start`, `bun run android`, atau `bun run ios` (iOS simulator membutuhkan macOS/Xcode).
- Workflow GitHub menjalankan konfigurasi, typecheck/tests/build website, typecheck Expo dan export bundle Web, Android, iOS. Export bukan APK/IPA.

## Konfigurasi client
Set EXPO_PUBLIC_NEWTON_ENV, EXPO_PUBLIC_NEWTON_API_URL, EXPO_PUBLIC_NEWTON_SUPABASE_URL, EXPO_PUBLIC_NEWTON_SUPABASE_PUBLISHABLE_KEY. Tidak ada fallback ke production. Mode development/staging menolak domain production yang diketahui; pengguna konfigurasi harus memastikan endpoint lain benar-benar terhubung ke staging. Hanya mode production yang mengizinkan domain resmi. Jangan menggunakan service_role atau secret sebagai EXPO_PUBLIC. Env tidak lengkap diblokir dengan pesan UI.

## Staging — perlu disiapkan sebelum uji integrasi
Supabase production sehat, tetapi daftar branch hanya menunjukkan main dengan status MIGRATIONS_FAILED. Jangan menjalankan migrasi ulang di production. Buat proyek/branch staging terisolasi (biaya/kuota dikonfirmasi pemilik), rekonsiliasi migrasi dengan schema aktual tanpa menyalin data pribadi, uji RLS dan Storage. Kode server dan browser sekarang mendukung konfigurasi staging eksplisit. Atur VITE_NEWTON_ENV=staging, VITE_NEWTON_SUPABASE_URL, dan VITE_NEWTON_SUPABASE_PUBLISHABLE_KEY pada build staging (gunakan nilai proyek staging yang sama dengan Expo). Atur SUPABASE_URL dan SUPABASE_PUBLISHABLE_KEY untuk helper API yang lama, dan NEWTON_STAGING_SUPABASE_SERVICE_ROLE_KEY hanya di environment server staging yang terproteksi; key production tidak boleh digunakan untuk staging. Jalankan build staging dengan ketiga variabel VITE_NEWTON_* secara eksplisit; tanpa mode, build web production mempertahankan perilaku lama, sedangkan local dev memerlukan konfigurasi nonproduction. Jangan aktifkan webhook/scheduler production di staging. Verifikasi seluruh route sebelum mengaktifkan preview Vercel. Hapus aturan penahanan branch hanya setelah isolasi diverifikasi. Gunakan akun dan data sintetis; jangan menguji booking/hapus akun/transaksi di production.

## EAS
eas.json menyiapkan development, preview dan production profiles. Development/staging memakai bundle identifier dan scheme terpisah; production mempertahankan ID yang ada. Belum ada projectId EAS terverifikasi: hubungkan proyek lewat akun Expo pemilik, atur variabel publik di environment EAS terkait, lalu jalankan `eas build --platform android --profile development` atau iOS setelah signing disiapkan. Jangan jalankan build production sampai persetujuan. Tidak ada kredensial Lovable yang dibutuhkan; kuota EAS dan signing akun developer terpisah.
