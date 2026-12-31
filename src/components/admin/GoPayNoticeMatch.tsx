import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { GoPayBridgeAdmin } from "./GoPayBridgeAdmin";
import { supabase } from "@/lib/newton-client";

const resultSchema = z.object({
  state: z.enum(["unmatched", "candidate_requires_review", "ambiguous", "reference_already_recorded"]),
  candidateCount: z.number().int().nonnegative(),
  candidates: z.array(z.object({
    id: z.string().uuid(), code: z.string(), status: z.string(),
    created_at: z.string(), payment_expires_at: z.string(), proof_submitted: z.boolean(),
  })).max(20),
  requiresMerchantReview: z.literal(true),
});
type Result = z.infer<typeof resultSchema>;
const messages: Record<Result["state"], string> = {
  unmatched: "Tidak ada kandidat. Periksa riwayat merchant atau rekonsiliasi manual.",
  candidate_requires_review: "Satu kandidat ditemukan. Ini bukan bukti pembayaran.",
  ambiguous: "Beberapa booking cocok. Jangan konfirmasi sebelum transaksi dapat dibedakan.",
  reference_already_recorded: "Referensi sudah tercatat di ledger. Jangan verifikasi ulang.",
};

export function GoPayNoticeMatch({ onSelectCode,canManageDevices=true }: { onSelectCode: (code: string) => void;canManageDevices?:boolean }) {
  const [amount, setAmount] = useState("");
  const [time, setTime] = useState(() => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 16));
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");

  async function find(event: FormEvent) {
    event.preventDefault();
    setResult(null);
    setError("");
    const gross = Number(amount);
    const at = new Date(time + ":00+07:00");
    if (!/^\d+$/.test(amount) || !Number.isSafeInteger(gross) || gross <= 0 || gross > 2147483647 || !Number.isFinite(at.getTime())) {
      setError("Isi nominal rupiah bulat dan waktu notifikasi WIB yang valid.");
      return;
    }
    setBusy(true);
    try {
      const { data, error: rpcError } = await supabase.rpc("admin_suggest_gopay_matches", {
        _gross_idr: gross, _notice_at: at.toISOString(), _transaction_id: reference.trim() || null,
      });
      if (rpcError) throw rpcError;
      setResult(resultSchema.parse(data));
    } catch {
      setError("Pencarian tidak berhasil. Periksa akses Admin, nominal, waktu (maksimal 24 jam terakhir), dan referensi.");
    } finally {
      setBusy(false);
    }
  }

  function clear() { setResult(null); setError(""); }
  return (
    <Card className="rounded-2xl border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg text-[#142b4d]">Pencocokan notifikasi GoPay</CardTitle>
        <p className="text-sm text-slate-600">Cari kandidat booking dari nominal dan waktu notifikasi. Notifikasi bukan bukti pembayaran; cocokkan referensi transaksi secara manual di riwayat GoPay Merchant.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <GoPayBridgeAdmin canManageDevices={canManageDevices} disabled={busy} onPick={(gross,at)=>{setAmount(String(gross));setTime(new Date(Date.parse(at)+7*3600000).toISOString().slice(0,16));setReference("");clear();}} />
        <form onSubmit={find} className="grid items-end gap-3 md:grid-cols-[1fr_1fr_1fr_auto]">
          <label className="space-y-1 text-sm font-medium text-slate-700">Nominal bruto (Rp)
            <input required inputMode="numeric" pattern="[0-9]+" maxLength={10} value={amount} disabled={busy} onChange={e => { setAmount(e.target.value); clear(); }} className="block h-10 w-full rounded-lg border border-slate-200 px-3" placeholder="20000"/>
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">Waktu notifikasi (WIB)
            <input required type="datetime-local" value={time} disabled={busy} onChange={e => { setTime(e.target.value); clear(); }} className="block h-10 w-full rounded-lg border border-slate-200 px-3"/>
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">No. transaksi merchant (opsional)
            <input maxLength={128} value={reference} disabled={busy} onChange={e => { setReference(e.target.value); clear(); }} className="block h-10 w-full rounded-lg border border-slate-200 px-3" placeholder="Jika tersedia"/>
          </label>
          <Button type="submit" disabled={busy}><Search className="mr-2 h-4 w-4"/>{busy ? "Mencari…" : "Cari kandidat"}</Button>
        </form>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {result && <div aria-live="polite" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="font-semibold text-amber-900">{messages[result.state]}</p>
          <p className="text-sm text-amber-900">{result.candidateCount} kandidat. Tidak ada status pembayaran yang diubah.</p>
          {result.candidates.map(candidate => <div key={candidate.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white p-2 text-sm">
            <div><strong>{candidate.code}</strong><p className="text-slate-600">{candidate.proof_submitted ? "Bukti telah diunggah" : "Bukti belum diunggah"}</p></div>
            <Button type="button" variant="outline" size="sm" onClick={() => onSelectCode(candidate.code)}>Cari booking</Button>
          </div>)}
          {result.candidateCount > result.candidates.length && <p className="text-xs text-amber-900">Hanya 20 kandidat pertama ditampilkan; periksa seluruh booking.</p>}
        </div>}
      </CardContent>
    </Card>
  );
}
