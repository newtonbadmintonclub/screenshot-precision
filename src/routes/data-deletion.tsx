import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, MessageCircle, ShieldCheck, Trash2 } from "lucide-react";
import { BRAND } from "@/lib/brand";

export const Route = createFileRoute("/data-deletion")({
  head: () => ({
    meta: [
      { title: "Penghapusan Data Pengguna — Newton Badminton Club Malang" },
      {
        name: "description",
        content:
          "Petunjuk resmi untuk meminta penghapusan data pribadi dan pemutusan akses akun dari Newton Badminton Club Malang.",
      },
      { name: "robots", content: "index,follow" },
      {
        property: "og:title",
        content: "Penghapusan Data Pengguna — Newton Badminton Club Malang",
      },
      {
        property: "og:description",
        content:
          "Cara mengajukan permintaan penghapusan data pribadi yang diproses oleh Newton BC.",
      },
    ],
  }),
  component: DataDeletionPage,
});

function DataDeletionPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:py-16">
      <Link
        to="/"
        className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-teal hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> Kembali ke Beranda
      </Link>

      <header className="mb-10 rounded-3xl bg-navy p-7 text-on-dark sm:p-10">
        <Trash2 className="mb-4 h-9 w-9 text-teal" />
        <p className="eyebrow text-teal">Privasi & Kendali Data</p>
        <h1 className="display-title mt-2 text-3xl sm:text-4xl">
          Penghapusan Data Pengguna
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-on-dark-muted">
          Kamu dapat meminta penghapusan data pribadi yang terkait dengan akun atau
          penggunaan layanan {BRAND.name}. Halaman ini menjelaskan cara mengajukan
          permintaan tersebut.
        </p>
        <p className="mt-5 text-xs text-on-dark-muted">
          Terakhir diperbarui: 5 Desember 2026
        </p>
      </header>

      <article className="prose prose-slate max-w-none space-y-8 text-sm leading-7 text-foreground">
        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">
            Cara meminta penghapusan data
          </h2>
          <p>
            Untuk mengajukan permintaan, hubungi Admin Newton BC melalui WhatsApp
            resmi menggunakan tombol di bawah. Gunakan nomor atau alamat email yang
            terhubung dengan akunmu jika memungkinkan, agar kami dapat menemukan
            data yang dimaksud dan memverifikasi bahwa permintaan berasal dari pemilik
            akun.
          </p>
          <a
            href={BRAND.waShortLink}
            target="_blank"
            rel="noreferrer"
            className="not-prose mt-4 inline-flex items-center gap-2 rounded-xl bg-teal px-5 py-3 text-sm font-bold text-white transition hover:opacity-90"
          >
            <MessageCircle className="h-4 w-4" />
            Hubungi Admin untuk Hapus Data
          </a>
          <p className="mt-4">
            Kamu juga dapat menyampaikan permintaan secara langsung kepada Admin
            melalui kanal komunikasi resmi Newton BC. Sertakan keterangan bahwa
            pesan tersebut adalah <strong>Permintaan Penghapusan Data Pengguna</strong>.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">
            Informasi yang perlu disertakan
          </h2>
          <ul className="list-disc space-y-2 pl-6">
            <li>Nama yang terdaftar pada akun Newton BC.</li>
            <li>Alamat email atau nomor WhatsApp yang terhubung dengan akun.</li>
            <li>Jika relevan, jelaskan apakah permintaan mencakup akun website, profil pemain/keanggotaan, atau data integrasi media sosial.</li>
            <li>Pernyataan bahwa kamu meminta penghapusan data pribadi yang terkait dengan akun tersebut.</li>
          </ul>
          <p>
            Demi keamanan, Admin dapat meminta verifikasi tambahan yang wajar sebelum
            memproses permintaan. Jangan pernah mengirimkan kata sandi, PIN, kode OTP,
            atau token akses melalui pesan.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">
            Data yang dapat diminta untuk dihapus
          </h2>
          <p>
            Setelah verifikasi, kamu dapat meminta penghapusan data akun dan profil,
            informasi keanggotaan, data pendaftaran kegiatan, serta data lain yang
            terkait dengan penggunaan layanan Newton BC, sepanjang penghapusannya
            diperbolehkan oleh ketentuan yang berlaku.
          </p>
          <p>
            Jika kamu pernah menghubungkan akun Instagram, Facebook, atau TikTok,
            sebutkan integrasi tersebut dalam permintaan agar Admin dapat meninjau
            data integrasi dan akses terkait. Kamu juga dapat mencabut izin aplikasi
            dari pengaturan keamanan atau aplikasi yang terhubung pada platform
            masing-masing.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">
            Peninjauan dan penyelesaian permintaan
          </h2>
          <p>
            Admin akan meninjau identitas pemohon, cakupan data, dan kewajiban yang
            berlaku. Jika permintaan dapat dipenuhi, data akan dihapus atau
            dianonimkan dari sistem yang berada dalam kendali Newton BC sejauh
            memungkinkan. Data yang wajib disimpan untuk memenuhi hukum, pembukuan
            transaksi, penyelesaian sengketa, keamanan, atau kepentingan sah lainnya
            dapat dipertahankan secara terbatas selama dasar penyimpanannya masih
            berlaku.
          </p>
          <p>
            Penghapusan dari sistem Newton BC tidak serta-merta menghapus data yang
            telah diproses secara terpisah oleh platform pihak ketiga sesuai kebijakan
            mereka. Untuk data tersebut, kamu mungkin perlu mengajukan permintaan
            langsung kepada penyedia terkait.
          </p>
          <p>
            Jika permintaan tidak dapat dipenuhi seluruhnya, Admin akan menjelaskan
            alasan dan bagian data yang masih harus dipertahankan, sejauh
            diperbolehkan oleh hukum.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">
            Penutupan akun
          </h2>
          <p>
            Jika tujuanmu adalah berhenti menggunakan layanan, tuliskan secara jelas
            bahwa kamu juga meminta penutupan akun. Penutupan akun dan penghapusan
            seluruh data merupakan tindakan yang dapat memiliki cakupan berbeda;
            Admin akan mengonfirmasi ruang lingkup permintaan sebelum melanjutkan.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-extrabold text-navy">
            Hubungan dengan Kebijakan Privasi
          </h2>
          <p>
            Penjelasan lebih lanjut mengenai pengumpulan, penggunaan, penyimpanan,
            pembagian, dan hak pengguna tersedia pada{" "}
            <Link
              to="/privacy-policy"
              className="font-semibold text-teal underline"
            >
              Kebijakan Privasi Newton BC
            </Link>
            .
          </p>
        </section>
      </article>

      <div className="mt-12 flex items-start gap-3 rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal" />
        <p>
          Newton BC akan menggunakan informasi yang kamu berikan untuk memverifikasi
          dan menangani permintaan ini. Kirimkan hanya informasi yang diperlukan
          melalui kanal resmi.
        </p>
      </div>
    </main>
  );
}
