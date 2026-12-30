import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/lib/newton-client";
import { Users } from "lucide-react";

export function SessionRoster({ eventId }: { eventId: string }) {
  const { user } = useAuth();
  const roster = useQuery({
    queryKey: ["session-roster", eventId, user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("newton_session_roster", { p_event: eventId });
      if (error) throw error;
      return data ?? [];
    },
    refetchInterval: 15_000,
    staleTime: 0,
  });
  return <div className="space-y-2 rounded-xl border border-border bg-card p-3 text-xs">
    <p className="flex items-center gap-2 font-semibold text-navy"><Users className="h-4 w-4 text-teal" /> Daftar Pemain terkonfirmasi</p>
    {!user ? <p className="text-muted-foreground">Masuk dan konfirmasi keikutsertaan untuk melihat daftar nama.</p> :
      roster.isLoading ? <p>Memuat daftar Pemain…</p> :
      roster.isError ? <button type="button" className="underline" onClick={() => void roster.refetch()}>Daftar belum tersedia. Coba lagi.</button> :
      !roster.data?.length ? <p className="text-muted-foreground">Daftar nama tersedia untuk Pemain terkonfirmasi pada sesi ini.</p> :
      <ul className="max-h-40 space-y-1 overflow-auto">{roster.data.map((p,i) => <li key={i} className="flex justify-between gap-2 rounded-lg bg-muted/50 px-2 py-1.5"><span className="font-medium text-navy">{p.display_name}{p.is_me ? " (Kamu)" : ""}</span><span className="shrink-0 text-muted-foreground">{p.skill}</span></li>)}</ul>}
  </div>;
}
