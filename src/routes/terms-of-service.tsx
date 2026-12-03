import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, FileText } from "lucide-react";
import { BRAND } from "@/lib/brand";

export const Route = createFileRoute("/terms-of-service")({
  head: () => ({
    meta: [
      { title: "Syarat & Ketentuan Layanan — Newton Badminton Club Malang" },
      { name: "description", content: "Syarat dan Ketentuan penggunaan website, portal pemain, pendaftaran, dan kegiatan Newton Badminton Club Malang." },
      { name: "robots", content: "index,follow" },
    ],
  }),
  component: TermsOfServicePage,
});

function TermsOfServicePage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:py-16">
      <Link to="/" className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-teal hover:underline">
        <ArrowLeft className="h-4 w-4" /> Kembali ke Beranda
      </Link>
      <header className="mb-10 rounded-3xl bg-navy p-7 text-on-dark sm:p-10">
        <FileText className="mb-4 h-9 w-9 text-orange" />
        <p className="eyebrow text-teal">Ketentuan Penggunaan</p>
        <h1 className="display-title mt-2 text-3xl sm:text-4xl">Syarat & Ketentuan Layanan</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-on-dark-muted">
          Ketentuan penggunaan website, portal pemain, pendaftaran, dan kegiatan {BRAND.name}.
        </p>
        <p className="mt-5 text-xs text-on-dark-muted">Terakhir diperbarui: 4 Desember 2026</p>
      </header>

      <article className="prose prose-slate max-w-none space-y-8 text-sm leading-7 text-foreground">
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">1. Ruang Lingkup dan Persetujuan</h2>
          <p>Dengan mengakses website {BRAND.domain}, membuat akun, mendaftar kegiatan, atau menggunakan layanan Newton BC, kamu menyatakan telah membaca dan menyetujui Syarat & Ketentuan ini serta Kebijakan Privasi kami. Jika tidak setuju, hentikan penggunaan fitur terkait.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">2. Akun Pengguna</h2>
          <ul className="list-disc space-y-2 pl-6">
            <li>Berikan informasi yang benar, akurat, dan terbaru saat membuat akun atau mendaftar kegiatan.</li>
            <li>Jaga kerahasiaan kata sandi, perangkat, dan akses akunmu. Aktivitas yang dilakukan melalui akunmu menjadi tanggung jawabmu, kecuali terjadi penggunaan tanpa izin yang telah kamu laporkan.</li>
            <li>Jangan menggunakan identitas orang lain, membuat akun untuk tujuan penipuan, atau mencoba mengakses akun dan sistem tanpa izin.</li>
            <li>Hubungi Admin jika mengetahui adanya akses tidak sah atau kesalahan data akun.</li>
          </ul>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">3. Pendaftaran Kegiatan dan Kuota</h2>
          <p>Informasi jadwal, lokasi, kategori, biaya, kuota, dan ketentuan khusus ditampilkan pada halaman kegiatan atau disampaikan oleh Admin. Pendaftaran dianggap berhasil sesuai status yang ditampilkan pada akun atau konfirmasi resmi Newton BC. Pengisian formulir saja tidak selalu berarti slot telah dikonfirmasi.</p>
          <p>Jika kuota penuh, fitur waiting list dapat digunakan apabila tersedia. Posisi waiting list bukan jaminan memperoleh slot. Konfirmasi slot mengikuti ketersediaan dan pemberitahuan dari sistem atau Admin.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">4. Pembayaran, Pembatalan, dan Pengembalian Dana</h2>
          <p>Biaya dan metode pembayaran mengikuti informasi yang ditampilkan untuk masing-masing kegiatan. Pengguna wajib memastikan nominal dan tujuan pembayaran sebelum menyelesaikan transaksi serta menyimpan bukti pembayaran.</p>
          <p>Ketentuan pembatalan, pemindahan slot, penggantian peserta, dan pengembalian dana dapat berbeda untuk setiap kegiatan dan akan diinformasikan pada halaman kegiatan atau oleh Admin. Jangan menganggap pembatalan otomatis menghasilkan pengembalian dana kecuali telah dikonfirmasi oleh Admin. Jika terdapat kendala pembayaran atau status transaksi, hubungi Admin dengan menyertakan referensi transaksi yang relevan; jangan mengirimkan PIN atau OTP.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">5. Perilaku dan Keselamatan di Lapangan</h2>
          <p>Peserta wajib menjaga sikap sportif, menghormati pemain lain, mengikuti arahan pengelola lapangan dan panitia, menggunakan perlengkapan yang sesuai, serta menjaga kebersihan dan fasilitas. Dilarang melakukan pelecehan, perundungan, kekerasan, diskriminasi, kecurangan, atau tindakan yang mengganggu keamanan dan kenyamanan peserta lain.</p>
          <p>Bulutangkis merupakan aktivitas fisik yang memiliki risiko cedera. Peserta bertanggung jawab menilai kondisi dan kemampuan fisiknya sendiri, melakukan pemanasan, serta berhenti apabila merasa tidak aman atau mengalami keluhan. Sampaikan kebutuhan bantuan kepada panitia jika diperlukan.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">6. Perubahan atau Pembatalan oleh Penyelenggara</h2>
          <p>Newton BC dapat menyesuaikan jadwal, lokasi, format, kuota, atau membatalkan kegiatan karena alasan operasional, keselamatan, kondisi lapangan, cuaca, atau keadaan di luar kendali yang wajar. Kami akan berupaya menyampaikan perubahan melalui kanal kontak yang tersedia. Penanganan pembayaran untuk kegiatan yang berubah atau dibatalkan akan diinformasikan oleh Admin sesuai kondisi kegiatan dan ketentuan yang berlaku.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">7. Konten dan Hak Kekayaan Intelektual</h2>
          <p>Nama, logo, desain, foto, teks, dan materi Newton BC dilindungi oleh ketentuan kekayaan intelektual yang berlaku. Kamu tidak boleh menggunakan atau mendistribusikan materi tersebut untuk tujuan komersial tanpa izin tertulis. Konten yang kamu kirimkan harus merupakan milikmu atau telah memperoleh izin yang diperlukan.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">8. Ketersediaan Layanan</h2>
          <p>Kami berupaya menjaga website tetap tersedia dan akurat, tetapi tidak menjamin layanan selalu bebas gangguan, keterlambatan, kesalahan, atau kehilangan koneksi. Fitur dapat diperbaiki, diubah, ditangguhkan, atau dihentikan sementara untuk pemeliharaan, keamanan, maupun alasan operasional.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">9. Pembatasan dan Penangguhan Akses</h2>
          <p>Kami dapat membatasi atau menangguhkan akses akun atau pendaftaran jika terdapat dugaan penipuan, pelanggaran ketentuan, gangguan terhadap sistem, perilaku yang membahayakan peserta, atau kewajiban hukum. Jika memungkinkan, pengguna akan diberi penjelasan dan kesempatan menghubungi Admin untuk klarifikasi.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">10. Tautan Pihak Ketiga</h2>
          <p>Website dapat menyediakan tautan ke layanan pihak ketiga seperti Google, penyedia pembayaran, peta, atau media sosial. Layanan tersebut memiliki syarat dan kebijakan sendiri. Newton BC tidak bertanggung jawab atas konten atau ketersediaan layanan pihak ketiga yang berada di luar kendali kami.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">11. Hukum yang Berlaku</h2>
          <p>Syarat & Ketentuan ini ditafsirkan berdasarkan hukum Republik Indonesia. Ketentuan ini tidak mengurangi hak pengguna yang tidak dapat dikesampingkan berdasarkan peraturan perundang-undangan yang berlaku. Perselisihan akan diupayakan diselesaikan terlebih dahulu melalui komunikasi dengan Admin secara baik-baik.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">12. Perubahan Ketentuan</h2>
          <p>Kami dapat memperbarui ketentuan ini dari waktu ke waktu. Perubahan akan dipublikasikan pada halaman ini beserta tanggal pembaruannya. Ketentuan yang berlaku untuk suatu kegiatan dapat dilengkapi informasi khusus pada halaman kegiatan tersebut.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">13. Kontak</h2>
          <p>Untuk pertanyaan atau bantuan terkait layanan dan ketentuan ini, hubungi Admin Newton BC melalui WhatsApp <a className="font-semibold text-teal underline" href={BRAND.waShortLink} target="_blank" rel="noreferrer">{BRAND.waDisplay}</a>.</p>
        </section>
      </article>
      <div className="mt-12 rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
        Ketentuan ini merupakan draf operasional untuk layanan Newton BC dan sebaiknya ditinjau oleh penasihat hukum sebelum dijadikan dokumen final yang mengikat.
      </div>
    </main>
  );
}
