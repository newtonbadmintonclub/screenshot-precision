import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { BRAND } from "@/lib/brand";

export const Route = createFileRoute("/privacy-policy")({
  head: () => ({
    meta: [
      { title: "Kebijakan Privasi — Newton Badminton Club Malang" },
      { name: "description", content: "Kebijakan Privasi Newton Badminton Club Malang mengenai pengumpulan, penggunaan, dan perlindungan data pribadi." },
      { name: "robots", content: "index,follow" },
    ],
  }),
  component: PrivacyPolicyPage,
});

function PrivacyPolicyPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:py-16">
      <Link to="/" className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-teal hover:underline">
        <ArrowLeft className="h-4 w-4" /> Kembali ke Beranda
      </Link>
      <header className="mb-10 rounded-3xl bg-navy p-7 text-on-dark sm:p-10">
        <ShieldCheck className="mb-4 h-9 w-9 text-teal" />
        <p className="eyebrow text-teal">Informasi & Perlindungan Data</p>
        <h1 className="display-title mt-2 text-3xl sm:text-4xl">Kebijakan Privasi</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-on-dark-muted">
          Kebijakan ini menjelaskan bagaimana {BRAND.name} mengelola informasi saat kamu menggunakan website dan layanan kami.
        </p>
        <p className="mt-5 text-xs text-on-dark-muted">Terakhir diperbarui: 4 Desember 2026</p>
      </header>

      <article className="prose prose-slate max-w-none space-y-8 text-sm leading-7 text-foreground">
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">1. Tentang Kebijakan Ini</h2>
          <p>{BRAND.name} ("Newton BC", "kami") menghargai privasi pengunjung, pemain, dan anggota komunitas. Kebijakan ini berlaku untuk website {BRAND.domain}, portal pemain, pendaftaran kegiatan, dan komunikasi layanan yang kami kelola.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">2. Informasi yang Kami Kumpulkan</h2>
          <p>Informasi yang dapat kami terima bergantung pada fitur yang kamu gunakan, antara lain:</p>
          <ul className="list-disc space-y-2 pl-6">
            <li><strong>Informasi akun:</strong> nama, alamat email, nomor WhatsApp, dan informasi profil seperti level permainan yang kamu berikan.</li>
            <li><strong>Informasi kegiatan:</strong> jadwal yang dipilih, data pendaftaran, status keikutsertaan, waiting list, dan tiket kegiatan.</li>
            <li><strong>Informasi transaksi:</strong> rincian pembayaran dan status transaksi yang diperlukan untuk memproses atau memverifikasi pendaftaran. Jangan mengirimkan PIN, kata sandi, atau kode OTP kepada kami.</li>
            <li><strong>Informasi teknis:</strong> data dasar perangkat, browser, log, dan penggunaan website yang dapat tercatat untuk keamanan serta pemeliharaan layanan.</li>
            <li><strong>Informasi komunikasi:</strong> isi pesan yang kamu kirim kepada Admin melalui kanal dukungan kami.</li>
          </ul>
          <p>Jika kamu memilih masuk menggunakan Google, proses autentikasi dilakukan melalui Google dan kami menerima informasi akun yang diperlukan untuk membuat atau mengakses akun Newton BC.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">3. Tujuan Penggunaan Informasi</h2>
          <p>Kami menggunakan informasi tersebut untuk membuat dan mengelola akun, memproses pendaftaran kegiatan, mengelola kuota dan waiting list, menerbitkan tiket, mencatat serta memverifikasi pembayaran, mengirim pembaruan layanan, menjawab pertanyaan, menjaga keamanan, dan meningkatkan kualitas website serta kegiatan komunitas.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">4. Dasar dan Persetujuan</h2>
          <p>Kami memproses informasi sejauh diperlukan untuk menyediakan layanan yang kamu minta, menjalankan pengelolaan kegiatan, memenuhi kewajiban yang berlaku, menjaga kepentingan keamanan yang wajar, atau berdasarkan persetujuanmu. Jika pemrosesan memerlukan persetujuan, kamu dapat menariknya dengan menghubungi Admin; penarikan persetujuan tidak membatalkan pemrosesan yang telah dilakukan secara sah sebelumnya.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">5. Penyimpanan dan Pembagian Informasi</h2>
          <p>Kami tidak menjual data pribadi. Informasi hanya dapat diakses oleh pengurus atau penyedia layanan yang memerlukannya untuk menjalankan fungsi terkait, seperti layanan hosting, database, autentikasi, komunikasi, atau pemrosesan pembayaran yang digunakan pada fitur tertentu. Penyedia tersebut dapat memproses data sesuai ketentuan dan kebijakan privasinya masing-masing.</p>
          <p>Kami juga dapat mengungkapkan informasi apabila diwajibkan oleh hukum, diperlukan untuk melindungi keamanan pengguna atau layanan, atau untuk menangani dugaan penyalahgunaan.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">6. Keamanan dan Retensi</h2>
          <p>Kami menerapkan langkah teknis dan organisatoris yang wajar untuk melindungi informasi. Namun, tidak ada transmisi atau penyimpanan elektronik yang dapat dijamin sepenuhnya aman. Informasi disimpan selama diperlukan untuk tujuan layanan, administrasi kegiatan, penyelesaian transaksi, keamanan, dan pemenuhan kewajiban yang berlaku; setelah itu akan dihapus atau dianonimkan sejauh memungkinkan.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">7. Hak dan Pilihan Pengguna</h2>
          <p>Kamu dapat meminta informasi mengenai data akunmu, memperbarui data yang tidak akurat, atau mengajukan penghapusan akun dan data pribadi dengan menghubungi Admin. Permintaan akan diverifikasi dan dapat dibatasi apabila data tertentu masih diperlukan untuk penyelesaian transaksi, keamanan, atau kewajiban hukum.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">8. Cookie dan Layanan Pihak Ketiga</h2>
          <p>Website dapat menggunakan penyimpanan lokal, cookie, atau teknologi serupa yang diperlukan untuk menjaga sesi login, keamanan, dan fungsi website. Tautan ke layanan pihak ketiga, termasuk Google dan kanal media sosial, tunduk pada kebijakan masing-masing penyedia. Kami tidak mengendalikan praktik privasi situs pihak ketiga tersebut.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">9. Privasi Anak</h2>
          <p>Layanan komunitas ditujukan bagi pengguna yang dapat memberikan persetujuan secara sah. Jika pendaftaran melibatkan anak atau pengguna yang belum cakap memberikan persetujuan, orang tua atau wali harus mendampingi dan memberikan persetujuan yang diperlukan. Hubungi Admin jika kamu menduga data anak diberikan tanpa persetujuan yang semestinya.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">10. Perubahan Kebijakan</h2>
          <p>Kami dapat memperbarui kebijakan ini dari waktu ke waktu. Versi terbaru akan dipublikasikan pada halaman ini beserta tanggal pembaruannya. Penggunaan layanan setelah perubahan dipublikasikan tunduk pada kebijakan yang telah diperbarui, sepanjang diperbolehkan oleh hukum.</p>
        </section>
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">11. Hubungi Kami</h2>
          <p>Untuk pertanyaan, permintaan akses, koreksi, atau penghapusan data, hubungi Admin Newton BC melalui WhatsApp di <a className="font-semibold text-teal underline" href={BRAND.waShortLink} target="_blank" rel="noreferrer">{BRAND.waDisplay}</a>.</p>
        </section>
      </article>
      <div className="mt-12 rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
        Halaman ini merupakan informasi kebijakan operasional website. Untuk memastikan kesesuaian penuh dengan proses bisnis dan ketentuan hukum yang berlaku, pengelola perlu meninjau isi kebijakan sebelum publikasi final.
      </div>
    </main>
  );
}
