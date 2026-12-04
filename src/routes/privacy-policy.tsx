import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { BRAND } from "@/lib/brand";

export const Route = createFileRoute("/privacy-policy")({
  head: () => ({
    meta: [
      { title: "Kebijakan Privasi — Newton Badminton Club Malang" },
      {
        name: "description",
        content:
          "Kebijakan Privasi Newton Badminton Club Malang tentang pengumpulan, penggunaan, penyimpanan, dan perlindungan data pribadi pengguna.",
      },
      { name: "robots", content: "index,follow" },
      { property: "og:title", content: "Kebijakan Privasi — Newton Badminton Club Malang" },
      {
        property: "og:description",
        content: "Pelajari bagaimana Newton BC mengelola dan melindungi data pribadi pengguna layanan.",
      },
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
          Kebijakan ini menjelaskan bagaimana {BRAND.name} mengumpulkan, menggunakan, menyimpan,
          dan melindungi informasi ketika kamu mengakses website dan menggunakan layanan kami.
        </p>
        <p className="mt-5 text-xs text-on-dark-muted">Terakhir diperbarui: 5 Desember 2026</p>
      </header>

      <article className="prose prose-slate max-w-none space-y-8 text-sm leading-7 text-foreground">
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">1. Ruang Lingkup dan Pengelola</h2>
          <p>
            {BRAND.name} (selanjutnya disebut "Newton BC", "kami") menghargai privasi pengunjung,
            pemain, dan anggota komunitas. Kebijakan ini berlaku untuk website {BRAND.domain},
            akun pengguna, pendaftaran dan pengelolaan kegiatan, serta komunikasi layanan yang
            disediakan melalui kanal resmi Newton BC.
          </p>
          <p>
            Dengan menggunakan fitur yang memerlukan data pribadi, kamu memahami bahwa informasi
            akan diproses sebagaimana dijelaskan dalam kebijakan ini dan sesuai ketentuan
            perlindungan data pribadi yang berlaku di Indonesia, termasuk Undang-Undang Nomor 27
            Tahun 2022 tentang Pelindungan Data Pribadi.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">2. Data yang Kami Kumpulkan</h2>
          <p>Jenis data yang diproses bergantung pada fitur yang kamu gunakan, antara lain:</p>
          <ul className="list-disc space-y-2 pl-6">
            <li><strong>Data identitas dan akun:</strong> nama, alamat email, nomor WhatsApp, foto profil atau informasi akun yang kamu berikan, serta pengenal akun yang diperlukan untuk autentikasi.</li>
            <li><strong>Data pemain dan keanggotaan:</strong> level permainan, preferensi atau informasi profil pemain, status keanggotaan, dan informasi lain yang kamu isi pada profil.</li>
            <li><strong>Data kegiatan:</strong> jadwal yang dipilih, pendaftaran, status keikutsertaan, waiting list, tiket, kehadiran, dan komunikasi terkait kegiatan.</li>
            <li><strong>Data pembayaran:</strong> nominal, waktu, metode, referensi, dan status pembayaran yang diperlukan untuk administrasi serta verifikasi. Kami tidak meminta PIN, kata sandi perbankan, atau kode OTP.</li>
            <li><strong>Data teknis:</strong> alamat IP, jenis perangkat dan browser, waktu akses, log keamanan, serta informasi diagnostik yang dicatat oleh layanan website dan infrastrukturnya.</li>
            <li><strong>Data komunikasi:</strong> pesan, pertanyaan, laporan, dan informasi yang kamu kirimkan kepada Admin melalui kanal dukungan.</li>
            <li><strong>Data akun media sosial:</strong> apabila fitur integrasi media sosial tersedia dan kamu memilih menghubungkan akun, kami dapat memproses identitas akun, izin akses, dan token akses yang diperlukan untuk menjalankan integrasi tersebut.</li>
          </ul>
          <p>
            Jika kamu memilih masuk menggunakan Google, penyedia autentikasi dapat memberikan
            informasi akun dasar seperti nama, alamat email, dan identitas akun sesuai izin yang
            kamu berikan pada proses login.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">3. Cara dan Tujuan Penggunaan Data</h2>
          <p>Kami menggunakan data pribadi sejauh diperlukan untuk:</p>
          <ul className="list-disc space-y-2 pl-6">
            <li>Membuat, memverifikasi, mengamankan, dan mengelola akun pengguna.</li>
            <li>Mengelola profil pemain, keanggotaan, pendaftaran, kuota, waiting list, tiket, dan kehadiran kegiatan.</li>
            <li>Mencatat, memproses, dan memverifikasi pembayaran serta menangani pertanyaan transaksi.</li>
            <li>Mengirim konfirmasi, pengingat, perubahan jadwal, informasi layanan, dan pemberitahuan penting.</li>
            <li>Menanggapi permintaan dukungan, keluhan, atau laporan penyalahgunaan.</li>
            <li>Menjaga keamanan, mencegah penipuan, memperbaiki gangguan, dan meningkatkan kualitas layanan.</li>
            <li>Menjalankan integrasi yang secara sadar kamu aktifkan, sesuai izin yang diberikan.</li>
            <li>Memenuhi kewajiban hukum dan menyelesaikan sengketa yang sah.</li>
          </ul>
        </section>

        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">4. Dasar Pemrosesan dan Persetujuan</h2>
          <p>
            Pemrosesan dilakukan berdasarkan satu atau lebih dasar yang diperbolehkan oleh
            peraturan yang berlaku, termasuk persetujuan yang sah, pemenuhan permintaan atau
            layanan yang kamu gunakan, kewajiban hukum, serta kepentingan yang sah sepanjang
            tidak mengesampingkan hakmu. Jika pemrosesan didasarkan pada persetujuan, kamu dapat
            menarik persetujuan tersebut dengan menghubungi Admin. Penarikan persetujuan tidak
            memengaruhi keabsahan pemrosesan yang telah dilakukan sebelumnya.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">5. Penyedia Layanan dan Pembagian Data</h2>
          <p>
            Kami tidak menjual data pribadi. Data hanya dibagikan secara terbatas kepada pengurus
            Newton BC yang berwenang dan penyedia layanan yang membantu operasional website,
            sepanjang diperlukan untuk tujuan yang dijelaskan dalam kebijakan ini.
          </p>
          <ul className="list-disc space-y-2 pl-6">
            <li><strong>Supabase:</strong> digunakan sebagai infrastruktur database dan layanan autentikasi untuk menyimpan serta mengelola data aplikasi.</li>
            <li><strong>Vercel:</strong> digunakan untuk hosting, pengiriman, dan operasional website.</li>
            <li><strong>Google:</strong> dapat terlibat ketika kamu memilih fitur login atau autentikasi menggunakan Google.</li>
            <li><strong>Penyedia pembayaran atau komunikasi:</strong> dapat menerima data transaksi atau kontak yang diperlukan apabila fitur dan penyedia tersebut digunakan untuk layanan terkait.</li>
            <li><strong>Platform media sosial:</strong> dapat menerima atau menyediakan data sesuai izin yang kamu berikan apabila kamu mengaktifkan integrasi akun media sosial.</li>
          </ul>
          <p>
            Penyedia pihak ketiga memproses data berdasarkan ketentuan dan kebijakan privasi
            masing-masing. Kami dapat mengungkapkan data apabila diwajibkan oleh hukum atau
            diperlukan secara proporsional untuk melindungi pengguna, komunitas, dan keamanan
            layanan.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">6. Penyimpanan dan Transfer Data</h2>
          <p>
            Data disimpan selama diperlukan untuk menyediakan layanan, mengelola kegiatan,
            menyelesaikan transaksi, menjaga keamanan, dan memenuhi kewajiban yang berlaku.
            Infrastruktur penyedia layanan dapat memproses atau menyimpan data di lokasi server
            yang berada di luar kota atau negara tempat kamu mengakses layanan. Dalam keadaan
            tersebut, kami berupaya menggunakan penyedia yang menerapkan perlindungan keamanan
            dan pemrosesan data yang sesuai.
          </p>
          <p>
            Setelah tujuan pemrosesan berakhir dan tidak ada kewajiban penyimpanan yang berlaku,
            data akan dihapus, dimusnahkan, atau dianonimkan sejauh memungkinkan.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">7. Keamanan Data</h2>
          <p>
            Kami menerapkan langkah teknis dan organisatoris yang wajar untuk mencegah akses,
            perubahan, pengungkapan, atau kehilangan data tanpa izin. Akses internal dibatasi
            sesuai kebutuhan pekerjaan. Meski demikian, transmisi melalui internet dan
            penyimpanan elektronik tidak dapat dijamin sepenuhnya aman. Kami akan menangani
            insiden keamanan data sesuai prosedur dan ketentuan hukum yang berlaku.
          </p>
          <p>
            Kamu juga bertanggung jawab menjaga kerahasiaan kata sandi, perangkat, dan akses
            akun. Jangan pernah membagikan kata sandi, PIN, atau kode OTP kepada siapa pun.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">8. Cookie dan Teknologi Serupa</h2>
          <p>
            Website dapat menggunakan cookie, penyimpanan lokal, dan teknologi serupa yang
            diperlukan untuk menjaga sesi login, preferensi, keamanan, serta fungsi dasar
            website. Jika di kemudian hari kami menggunakan teknologi analitik atau pemasaran
            tambahan yang memerlukan pilihan pengguna, informasi dan mekanisme persetujuannya
            akan disediakan sesuai ketentuan yang berlaku.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">9. Hak Pengguna</h2>
          <p>
            Sesuai ketentuan perlindungan data pribadi yang berlaku, kamu dapat mengajukan
            permintaan untuk:
          </p>
          <ul className="list-disc space-y-2 pl-6">
            <li>Mendapatkan informasi mengenai pemrosesan dan akses terhadap data pribadimu.</li>
            <li>Memperbarui atau memperbaiki data yang tidak akurat atau tidak lengkap.</li>
            <li>Meminta penghapusan atau pemusnahan data pribadi sesuai ketentuan yang berlaku.</li>
            <li>Menarik persetujuan atau meminta penghentian pemrosesan pada kondisi yang diperbolehkan.</li>
            <li>Mengajukan keberatan atau keluhan atas pemrosesan data pribadi.</li>
          </ul>
          <p>
            Untuk melindungi akun, kami dapat meminta verifikasi identitas sebelum memproses
            permintaan. Permintaan tertentu dapat ditolak atau dibatasi apabila data masih
            diperlukan untuk kewajiban hukum, penyelesaian transaksi, keamanan, atau kepentingan
            sah lainnya yang diperbolehkan.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">10. Anak dan Pengguna di Bawah Umur</h2>
          <p>
            Jika layanan digunakan oleh anak atau seseorang yang belum cakap memberikan
            persetujuan secara mandiri, pendaftaran dan pemrosesan data harus dilakukan dengan
            keterlibatan serta persetujuan orang tua atau wali sesuai ketentuan yang berlaku.
            Hubungi Admin apabila kamu menduga data anak diberikan tanpa persetujuan yang
            diperlukan.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">11. Tautan dan Layanan Pihak Ketiga</h2>
          <p>
            Website dapat memuat tautan ke Google, WhatsApp, Instagram, TikTok, atau layanan
            pihak ketiga lainnya. Saat kamu meninggalkan website kami atau menggunakan layanan
            tersebut, aktivitas dan data yang kamu berikan tunduk pada kebijakan penyedia
            bersangkutan. Kami tidak mengendalikan seluruh praktik privasi layanan pihak ketiga.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">12. Perubahan Kebijakan</h2>
          <p>
            Kami dapat memperbarui kebijakan ini untuk menyesuaikan perubahan layanan, teknologi,
            atau peraturan. Versi terbaru akan dipublikasikan pada halaman ini dengan tanggal
            pembaruan. Jika perubahan berdampak penting terhadap cara data diproses, kami akan
            berupaya memberikan pemberitahuan melalui kanal yang tersedia.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">13. Hubungi Kami dan Permintaan Data</h2>
          <p>
            Untuk pertanyaan, permintaan akses, koreksi, penghapusan, penarikan persetujuan,
            atau keluhan terkait data pribadi, hubungi Admin Newton BC melalui WhatsApp di{" "}
            <a className="font-semibold text-teal underline" href={BRAND.waShortLink} target="_blank" rel="noreferrer">
              {BRAND.waDisplay}
            </a>
            . Sertakan penjelasan permintaan dan informasi akun secukupnya. Jangan mengirimkan
            kata sandi, PIN, atau kode OTP.
          </p>
          <p>
            Website resmi: <a className="font-semibold text-teal underline" href={`https://${BRAND.domain}`} target="_blank" rel="noreferrer">{BRAND.domain}</a>.
          </p>
        </section>
      </article>

      <div className="mt-12 rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
        Kebijakan ini merupakan dokumen operasional untuk layanan Newton BC. Pengelola perlu
        memastikan seluruh praktik pemrosesan, daftar penyedia, masa retensi, dan mekanisme
        permintaan data sesuai dengan implementasi aktual serta meninjau dokumen ini bersama
        penasihat hukum sebelum ditetapkan sebagai kebijakan final.
      </div>
    </main>
  );
}
