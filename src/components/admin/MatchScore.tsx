import { useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/newton-client";

export type Score = { score_a: number | null; score_b: number | null };
type Game = Score & { id: string; status: string };
const labels: Record<string, string> = {
  planned: "Terjadwal",
  in_progress: "Sedang bermain",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

export function MatchScore({ game, reload }: { game: Game; reload: () => Promise<unknown> }) {
  const [a, setA] = useState(game.score_a?.toString() ?? "");
  const [b, setB] = useState(game.score_b?.toString() ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const valid = /^\d{1,3}$/.test(a) && /^\d{1,3}$/.test(b) && Number(a) !== Number(b);
  async function save(status: string) {
    if (busy || (status === "completed" && !valid)) return;
    setBusy(true);
    setError("");
    try {
      const patch =
        status === "completed"
          ? { score_a: Number(a), score_b: Number(b) }
          : { score_a: null, score_b: null };
      let update = supabase
        .from("event_matches")
        .update({ status, ...patch })
        .eq("id", game.id)
        .eq("status", game.status);
      update =
        game.score_a === null ? update.is("score_a", null) : update.eq("score_a", game.score_a);
      update =
        game.score_b === null ? update.is("score_b", null) : update.eq("score_b", game.score_b);
      const { error, data } = await update.select("id").maybeSingle();
      if (error || !data) {
        setError("Perubahan gagal. Periksa data terbaru dan coba lagi.");
      }
      await reload();
    } catch {
      setError("Gagal terhubung. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="col-span-full space-y-2 border-t pt-3">
      <p className="font-semibold text-sm">{labels[game.status] ?? game.status}</p>
      {game.status === "planned" && (
        <Button disabled={busy} onClick={() => save("in_progress")}>
          Mulai dan panggil Pemain
        </Button>
      )}
      {["in_progress", "completed"].includes(game.status) && (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <label>
              Regu A
              <input
                className="block w-20 rounded border p-2"
                inputMode="numeric"
                maxLength={3}
                value={a}
                onChange={(e) => setA(e.target.value)}
              />
            </label>
            <label>
              Regu B
              <input
                className="block w-20 rounded border p-2"
                inputMode="numeric"
                maxLength={3}
                value={b}
                onChange={(e) => setB(e.target.value)}
              />
            </label>
            <Button
              disabled={
                !valid || busy || (game.score_a === Number(a) && game.score_b === Number(b))
              }
              onClick={() => save("completed")}
            >
              {game.status === "completed" ? "Koreksi skor" : "Simpan skor akhir"}
            </Button>
          </div>
          {!valid && <p className="text-xs">Isi dua skor berbeda, masing-masing 0–999.</p>}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
