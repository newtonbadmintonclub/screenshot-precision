import { isGoPaySimulation, newtonDbConfig, NEWTON_SUPABASE_URL } from "@/lib/newton-db";
import { supabase } from "@/lib/newton-client";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import QRCode from "react-qr-code";
import { CheckCircle2, Loader2, QrCode, TimerOff } from "lucide-react";
import { startQrisPayment } from "@/lib/payments.functions";
import { formatRp } from "@/lib/brand";
import { Button } from "@/components/ui/button";

function useCountdown(target?: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!target) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [target]);
  if (!target) return null;
  const ms = Math.max(0, new Date(target).getTime() - now);
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return { ms, label: `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` };
}

export function useQrisMode() {
  const query = useQuery({
    queryKey: ["newton-qris-mode"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_newton_qris_mode", {});
      if (error) throw error;
      return data;
    },
    refetchInterval: 5000,
    staleTime: 0,
  });
  const live = !query.isError && query.data === "live" && newtonDbConfig().url === NEWTON_SUPABASE_URL;
  const simulation = !query.isError && query.data === "simulation" && isGoPaySimulation();
  return { live, simulation, enabled: live || simulation };
}

export function QrisPanel(props: Parameters<typeof GatewayPanel>[0]) {
  const provider = useQuery({
    queryKey: ["booking-payment-provider", props.bookingId],
    queryFn: async () => {
      const { data, error } = await supabase.from("bookings").select("payment_provider").eq("id", props.bookingId).single();
      if (error) throw error;
      return data.payment_provider;
    },
    retry: false,
  });
  if (provider.isError) return <p role="alert">Pembayaran belum bisa dimuat. Coba lagi dari Mabar Saya.</p>;
  if (provider.isLoading) return <p>Memuat metode pembayaran…</p>;
  if (provider.data === "gopay_manual") return <ManualQris bookingId={props.bookingId} />;
  if (provider.data === "xendit") return <GatewayPanel {...props} />;
  return <p>Metode pembayaran tidak tersedia.</p>;
}

function ManualQris({ bookingId }: { bookingId: string }) {
  const mode = useQrisMode();
  const client = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const query = useQuery({
    queryKey: ["manual-qris", bookingId],
    queryFn: async () => {
      const { data, error } = await supabase.from("bookings")
        .select("code,amount,status,payment_expires_at").eq("id", bookingId).single();
      if (error) throw error;
      return data;
    },
    refetchInterval: q => ["awaiting_payment","pending_verification"].includes(q.state.data?.status ?? "") ? 10000 : false,
  });
  const row = query.data;
  const timer = useCountdown(row?.payment_expires_at ?? undefined);
  useEffect(() => {
    if (row?.status === "confirmed") {
      for (const key of ["my-bookings", "notifications", "events"]) void client.invalidateQueries({ queryKey: [key] });
    }
  }, [client, row?.status]);
  async function uploadProof() {
    if (!file || busy) return;
    if (!["image/jpeg","image/png"].includes(file.type) || file.size === 0 || file.size > 5 * 1024 * 1024) {
      setMessage("Pilih bukti JPG/PNG maksimal 5 MB."); return;
    }
    setBusy(true); setMessage("");
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) throw new Error("Silakan masuk kembali.");
      const path = data.user.id + "/" + bookingId + "/" + crypto.randomUUID() + (file.type === "image/png" ? ".png" : ".jpg");
      const uploaded = await supabase.storage.from("booking-payment-proofs").upload(path,file,{contentType:file.type,upsert:false});
      if (uploaded.error) throw uploaded.error;
      const result = await supabase.rpc("submit_booking_transfer_proof",{_booking_id:bookingId,_proof_path:path});
      if (result.error) throw result.error;
      await Promise.all([query.refetch(),client.invalidateQueries({queryKey:["my-bookings"]}),client.invalidateQueries({queryKey:["events"]})]);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Bukti belum terkirim."); }
    finally { setBusy(false); }
  }
  return <div className="space-y-3 rounded-xl border bg-card p-4 text-sm">
    <strong>{mode.simulation ? "Simulasi QRIS GoPay Merchant • Jangan kirim uang" : "QRIS GoPay Merchant"}</strong>
    {query.isError ? <p>Gagal memuat booking. Buka kembali Mabar Saya.</p> : !row ? <p>Memuat…</p> :
      row.status === "confirmed" ? <p>Pembayaran terverifikasi. Kamu berhasil join Mabar.</p> :
      row.status === "pending_verification" ? <p>Bukti QRIS terkirim. Tunggu pemeriksaan Admin.</p> :
      row.status !== "awaiting_payment" || !timer?.ms ? <p>Sesi pembayaran tidak aktif. Jika dana sudah dikirim, jangan bayar lagi dan hubungi Admin dengan kode booking.</p> :
      <><p className="font-semibold">{row.code} • {formatRp(row.amount)} • Sisa waktu {timer.label}</p>
      {mode.live && <div className="space-y-2 text-center">
        <div className="mx-auto w-fit rounded-xl border bg-white p-4"><QRCode value="00020101021126610014COM.GO-JEK.WWW01189360091437264263530210G7264263530303UMI51440014ID.CO.QRIS.WWW0215ID10266775569320303UMI5204794153033605802ID5921Newton Badminton Club6006MALANG61056512462070703A016304B7EB" size={230} /></div>
        <p className="font-bold">Newton Badminton Club</p>
        <p>NMID: ID1026677556932</p>
        <p>Scan atau simpan tangkapan layar QRIS, lalu bayar tepat <strong>{formatRp(row.amount)}</strong> melalui aplikasi yang mendukung QRIS. Pastikan nama merchant dan nominal benar sebelum membayar.</p>
        <p>QRIS statis: nominal diisi sendiri. Bayar hanya sekali dan unggah bukti sebelum waktu habis. Nama kamu masuk daftar Pemain setelah pemeriksaan Admin.</p>
      </div>}
      {mode.simulation && <p>Gunakan bukti fiktif JPG/PNG. Jangan kirim uang atau unggah data rekening pribadi.</p>}
      {!mode.enabled && <p>QRIS sedang dinonaktifkan. Jangan melakukan pembayaran baru. Jika sudah membayar, unggah bukti sebelum waktu habis atau hubungi Admin.</p>}
      <p>Unggah bukti JPG/PNG maksimal 5 MB. Tutupi informasi rekening pribadi yang tidak diperlukan; sisakan nama merchant, nominal, waktu, bank dan referensi transaksi.</p>
      <input aria-label="Bukti QRIS" type="file" accept="image/jpeg,image/png" onChange={event => setFile(event.target.files?.[0] ?? null)} />
      <Button type="button" disabled={!file || busy} onClick={() => void uploadProof()}>{busy ? "Mengunggah…" : "Unggah bukti QRIS"}</Button>
      {message && <p role="alert">{message}</p>}</>}
  </div>;
}

function GatewayPanel({ bookingId, onSwitchToTransfer, switching }: { bookingId: string; onSwitchToTransfer?: () => void; switching?: boolean }) {
  const start = useServerFn(startQrisPayment);
  const queryClient = useQueryClient();
  const q = useQuery({
    queryKey: ["qris", bookingId],
    queryFn: () => start({ data: { bookingId } }),
    refetchInterval: (query) => (query.state.data?.state === "awaiting" ? 4000 : false),
    retry: false,
  });
  const result = q.data;
  const countdown = useCountdown(result && result.state === "awaiting" ? result.expiresAt : undefined);

  useEffect(() => {
    if (q.data?.state === "confirmed") {
      queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
      queryClient.invalidateQueries({ queryKey: ["events"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    }
  }, [q.data?.state, queryClient]);

  if (q.isLoading) {
    return (
      <div className="grid place-items-center gap-3 py-10 text-sm text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin text-teal" /> Menyiapkan QRIS…
      </div>
    );
  }

  if (q.isError) {
    return (
      <div className="space-y-3 rounded-xl bg-destructive/5 p-4 text-sm">
        <p className="font-semibold text-destructive">QRIS gagal dibuat</p>
        <p className="text-muted-foreground">{(q.error as Error).message}</p>
        <Button variant="outline" onClick={() => q.refetch()}>Coba lagi</Button>
      </div>
    );
  }

  const data = q.data;
  if (!data) return null;

  if (data.state === "confirmed") {
    return (
      <div className="space-y-2 rounded-2xl bg-success-soft p-6 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-success" />
        <p className="font-display text-lg font-extrabold text-navy">Pembayaran diterima!</p>
        <p className="text-sm text-muted-foreground">Kamu berhasil join Mabar. Cek daftar Pemain di Mabar Saya.</p>
      </div>
    );
  }

  if (data.state === "expired" || (countdown && countdown.ms === 0)) {
    return (
      <div className="space-y-2 rounded-2xl bg-muted p-6 text-center">
        <TimerOff className="mx-auto h-8 w-8 text-muted-foreground" />
        <p className="font-bold text-navy">Waktu pembayaran habis</p>
        <p className="text-sm text-muted-foreground">Slot dilepas. Silakan daftar ulang dari Jadwal Mabar.</p>
      </div>
    );
  }

  if (data.state === "unavailable") {
    return (
      <div className="space-y-3 rounded-2xl border border-orange/30 bg-orange-soft p-5 text-sm">
        <p className="flex items-center gap-2 font-bold text-navy">
          <QrCode className="h-4 w-4 text-orange" /> QRIS belum aktif
        </p>
        <p className="text-muted-foreground">{data.message}</p>
        {onSwitchToTransfer && (
          <Button variant="default" onClick={onSwitchToTransfer} disabled={switching}>
            {switching && <Loader2 className="animate-spin" />} Ganti ke Transfer Manual
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 text-center">
      <div className="mx-auto w-fit rounded-2xl border-4 border-navy bg-card p-4 shadow-card">
        <QRCode value={data.qrString} size={196} />
      </div>
      <div>
        <p className="eyebrow text-teal">Scan QRIS • {data.code}</p>
        <p className="font-display text-2xl font-extrabold text-navy">{formatRp(data.amount)}</p>
        {countdown && (
          <p className="text-sm text-muted-foreground">
            Bayar dalam <span className="font-bold text-orange">{countdown.label}</span> — slot kamu ditahan.
          </p>
        )}
      </div>
      <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Menunggu konfirmasi otomatis dari bank…
      </p>
    </div>
  );
}

