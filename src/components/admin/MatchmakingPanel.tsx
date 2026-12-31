import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock3, Dices, RefreshCw, Search, Swords, Users, UserCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/lib/newton-client";

type EventOption = { id: string; title: string; starts_at: string; venue: string; courts: string[] };
type Player = { id: string; code: string; player_name: string; whatsapp: string; level: string; created_at: string };
type Attendance = { id: string; booking_id: string; event_id: string; status: string; checked_in_at: string | null };
type Match = { id: string; court: string; players: Player[]; teamA: Player[]; teamB: Player[] };
type SavedMatch = { id: string; match_no: number; court: string; status: string; match_players: { team: string; position: number; booking: Player | null }[] };
const LEVEL_LABEL: Record<string, string> = { Beginner: "Beginner", Intermediate: "Intermediate", Advance: "Advance" };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}
function shuffle<T>(items: T[]) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [result[index], result[swap]] = [result[swap]!, result[index]!];
  }
  return result;
}
function buildMatches(players: Player[], courts: string[], seed: number) {
  const randomized = [
    ...shuffle(players.filter((player) => player.level === "Advance")),
    ...shuffle(players.filter((player) => player.level === "Intermediate")),
    ...shuffle(players.filter((player) => player.level === "Beginner")),
    ...shuffle(players.filter((player) => !["Advance", "Intermediate", "Beginner"].includes(player.level))),
  ];
  const usableCourts = courts.length ? courts : ["Lapangan 1"];
  const matches: Match[] = [];
  for (let index = 0; index + 3 < randomized.length; index += 4) {
    const [first, second, third, fourth] = randomized.slice(index, index + 4);
    if (!first || !second || !third || !fourth) continue;
    matches.push({
      id: `match-${seed}-${index / 4}`,
      court: usableCourts[(index / 4) % usableCourts.length] ?? "Lapangan 1",
      players: [first, second, third, fourth],
      teamA: [first, fourth],
      teamB: [second, third],
    });
  }
  return { matches, waiting: randomized.slice(matches.length * 4) };
}

export function MatchmakingPanel({ mode = "matchmaking", scoped=false }: { mode?: "matchmaking" | "attendance"; scoped?:boolean }) {
  const attendanceOnly = mode === "attendance";
  const queryClient = useQueryClient();
  const [eventId, setEventId] = useState("");
  const [search, setSearch] = useState("");
  const [attendanceFilter, setAttendanceFilter] = useState<"all" | "present" | "absent">("all");
  const [seed, setSeed] = useState(0);
  const events = useQuery({
    queryKey: ["admin-matchmaking-events"],
    queryFn: async () => {
      const { data, error } = await supabase.from("events").select("id,title,starts_at,venue,courts").order("starts_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as EventOption[];
    },
    staleTime: 60_000,
  });
  const players = useQuery({
    queryKey: ["admin-matchmaking-players", eventId],
    enabled: !!eventId,
    queryFn: async () => {
      if(scoped){const {data,error}=await supabase.rpc("admin_scoped_mabar_roster",{_event_id:eventId});if(error)throw error;return (data as (Player&{status:string})[]).filter(p=>p.status==="confirmed").map(p=>({...p,whatsapp:""}));}
      const { data, error } = await supabase.from("bookings")
        .select("id,code,player_name,whatsapp,level,created_at")
        .eq("event_id", eventId).eq("status", "confirmed").order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Player[];
    },
    refetchInterval: 20_000,
  });
  const attendance = useQuery({
    queryKey: ["admin-event-attendance", eventId],
    enabled: !!eventId,
    queryFn: async () => {
      const { data, error } = await supabase.from("event_attendance")
        .select("id,booking_id,event_id,status,checked_in_at").eq("event_id", eventId);
      if (error) throw error;
      return (data ?? []) as Attendance[];
    },
    refetchInterval: 10_000,
  });
  const latestPlan = useQuery({
    queryKey: ["admin-event-match-plan", eventId],
    enabled: !attendanceOnly && !!eventId,
    queryFn: async () => {
      const { data, error } = await supabase.from("event_match_plans")
        .select("id,title,created_at").eq("event_id", eventId).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return data as { id: string; title: string; created_at: string } | null;
    },
  });
  const savedMatches = useQuery({
    queryKey: ["admin-saved-matches", latestPlan.data?.id],
    enabled: !attendanceOnly && !!latestPlan.data?.id,
    queryFn: async () => {
      const { data: matchRows, error: matchError } = await supabase.from("event_matches")
        .select("id,match_no,court,status").eq("plan_id", latestPlan.data!.id).order("match_no", { ascending: true });
      if (matchError) throw matchError;
      const ids = (matchRows ?? []).map((match) => match.id);
      if (!ids.length) return [] as SavedMatch[];
      const { data: assignments, error: assignmentError } = await supabase.from("event_match_players")
        .select("match_id,team,position,booking_id").in("match_id", ids);
      if (assignmentError) throw assignmentError;
      const bookingIds = [...new Set((assignments ?? []).map((item) => item.booking_id))];
      const { data: bookingRows, error: bookingError } = scoped ? await supabase.rpc("admin_scoped_mabar_roster",{_event_id:eventId}) : await supabase.from("bookings")
        .select("id,code,player_name,whatsapp,level,created_at").in("id", bookingIds);
      if (bookingError) throw bookingError;
      const bookingById = new Map(((bookingRows ?? []) as Player[]).map((booking) => [booking.id, booking]));
      return (matchRows ?? []).map((match) => ({
        ...match,
        match_players: (assignments ?? []).filter((item) => item.match_id === match.id)
          .map((item) => ({ team: item.team, position: item.position, booking: bookingById.get(item.booking_id) ?? null })),
      })) as SavedMatch[];
    },
  });

  const attendanceByBooking = useMemo(() => new Map((attendance.data ?? []).map((item) => [item.booking_id, item])), [attendance.data]);
  const checkedInPlayers = useMemo(() => (players.data ?? []).filter((player) => attendanceByBooking.get(player.id)?.status === "checked_in"), [players.data, attendanceByBooking]);
  const selectedEvent = events.data?.find((event) => event.id === eventId);
  const generated = useMemo(() => buildMatches(checkedInPlayers, selectedEvent?.courts ?? [], seed), [checkedInPlayers, selectedEvent?.courts, seed]);
  const visiblePlayers = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("id-ID");
    return (players.data ?? []).filter((player) => {
      const present = attendanceByBooking.get(player.id)?.status === "checked_in";
      const matchesStatus = attendanceFilter === "all" || (attendanceFilter === "present" ? present : !present);
      const matchesSearch = !term || [player.player_name, player.code, player.whatsapp, player.level].some((value) => (value ?? "").toLocaleLowerCase("id-ID").includes(term));
      return matchesStatus && matchesSearch;
    });
  }, [players.data, search, attendanceFilter, attendanceByBooking]);

  const checkIn = useMutation({
    mutationFn: async (bookingId: string) => {
      if(scoped){const {error}=await supabase.rpc("admin_scoped_mabar_attendance",{_booking_id:bookingId,_present:true});if(error)throw error;return;}
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) throw userError ?? new Error("Sesi Admin tidak ditemukan.");
      const values = { status: "checked_in" as const, checked_in_at: new Date().toISOString(), checked_in_by: user.id };
      // Never overwrite the first check-in when two admins record the same player.
      const table = supabase.from("event_attendance");
      const write = attendanceByBooking.get(bookingId)?.status === "no_show"
        ? table.update(values).eq("event_id", eventId).eq("booking_id", bookingId).eq("status", "no_show")
        : table.insert({ event_id: eventId, booking_id: bookingId, ...values });
      const { error } = await write.select("id").single();
      if (error) throw new Error(error.code === "23505" ? "Kehadiran sudah tercatat. Daftar diperbarui." : "Gagal mencatat kehadiran. Periksa status pendaftaran dan izin Admin.");
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-event-attendance", eventId] });
    },
  });
  const undoCheckIn = useMutation({
    mutationFn: async (bookingId: string) => {
      if(scoped){const {error}=await supabase.rpc("admin_scoped_mabar_attendance",{_booking_id:bookingId,_present:false});if(error)throw error;return;}
      const { error } = await supabase.from("event_attendance").delete().eq("event_id", eventId).eq("booking_id", bookingId);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-event-attendance", eventId] });
      await queryClient.invalidateQueries({ queryKey: ["admin-event-match-plan", eventId] });
    },
  });
  const savePlan = useMutation({
    mutationFn: async () => {
      const payload = generated.matches.map((match) => ({
        court: match.court,
        team_a: match.teamA.map((player) => player.id),
        team_b: match.teamB.map((player) => player.id),
      }));
      const { data, error } = await supabase.rpc(scoped?"admin_scoped_mabar_match_plan":"admin_save_event_match_plan", {
        _event_id: eventId, _matches: payload, _title: `Susunan Pertandingan • ${selectedEvent?.title ?? "Mabar"}`,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-event-match-plan", eventId] });
    },
  });

  const checkedCount = checkedInPlayers.length;
  const notCheckedCount = Math.max((players.data?.length ?? 0) - checkedCount, 0);
  const matchError = checkIn.error ?? undoCheckIn.error ?? savePlan.error;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Pemain terkonfirmasi" value={players.data?.length} icon={<Users />} />
        <Metric label="Sudah check-in" value={checkedCount} icon={<UserCheck />} />
        <Metric label="Belum check-in" value={notCheckedCount} icon={<Clock3 />} />
        {!attendanceOnly && <Metric label="Pertandingan siap" value={generated.matches.length} icon={<Swords />} />}
      </div>
      <div className="rounded-xl border border-teal-100 bg-teal-50/70 px-4 py-3">
        <p className="text-sm font-bold text-[#142b4d]">{attendanceOnly ? "Absensi tanpa tiket" : "Alur Presensi → Matchmaking"}</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">Hanya peserta dengan booking Terkonfirmasi yang dapat di-check-in. Hanya pemain yang sudah check-in yang dapat masuk ke susunan pertandingan. Jadwal tersimpan permanen dan dapat dibuka kembali.</p>
      </div>
      <Card className="rounded-2xl border-slate-200 bg-white shadow-sm">
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="font-display text-lg text-[#142b4d]">Pilih jadwal mabar</CardTitle>
          <CardDescription>Pilih event yang sedang berjalan untuk mencatat kehadiran peserta.</CardDescription>
          <div className="flex flex-col gap-2 pt-2 sm:flex-row">
            <select disabled={checkIn.isPending || undoCheckIn.isPending} aria-label="Pilih jadwal mabar" value={eventId} onChange={(event) => { checkIn.reset(); setEventId(event.target.value); setSeed(0); setSearch(""); setAttendanceFilter("all"); }} className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700">
              <option value="">Pilih jadwal mabar...</option>
              {(events.data ?? []).map((event) => <option key={event.id} value={event.id}>{event.title} — {formatDate(event.starts_at)}</option>)}
            </select>
            <Button variant="outline" size="sm" onClick={() => { void Promise.all([events.refetch(), players.refetch(), attendance.refetch()]); }} disabled={events.isFetching || players.isFetching || attendance.isFetching} className="h-10 border-slate-200">
              <RefreshCw className={`mr-2 h-4 w-4 ${events.isFetching || players.isFetching || attendance.isFetching ? "animate-spin" : ""}`} /> Perbarui
            </Button>
          </div>
          {selectedEvent && <p className="text-xs text-slate-500">{selectedEvent.venue} • {selectedEvent.courts?.length ? selectedEvent.courts.join(", ") : "Lapangan belum ditentukan"}</p>}
        </CardHeader>
        <CardContent className="space-y-4 p-4 sm:p-5">
          {events.isError ? <ErrorText message={events.error.message} /> : events.isLoading ? <div className="h-20 animate-pulse rounded-xl bg-slate-100" /> :
            !eventId ? <EmptyState title="Pilih jadwal terlebih dahulu" message="Daftar peserta dan presensi akan muncul setelah jadwal dipilih." /> :
            players.isError || attendance.isError ? <ErrorText message={players.error?.message ?? attendance.error?.message ?? "Gagal memuat peserta."} /> :
            players.isLoading || attendance.isLoading ? <div className="h-24 animate-pulse rounded-xl bg-slate-100" /> :
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><h3 className="font-display text-base font-bold text-[#142b4d]">Presensi peserta</h3><p className="text-xs text-slate-500">Check-in dilakukan Admin saat pemain hadir di lokasi.</p></div>
                <Badge variant="outline" className="border-teal-200 bg-teal-50 text-teal-800">{checkedCount} / {players.data?.length ?? 0} hadir</Badge>
              </div>
              <div className="flex flex-wrap gap-2"><label className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-slate-200 px-3"><Search className="h-4 w-4 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Cari pemain" placeholder="Cari nama pemain..." className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" /></label><select aria-label="Filter kehadiran" value={attendanceFilter} onChange={(event) => setAttendanceFilter(event.target.value as "all" | "present" | "absent")} className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm"><option value="all">Semua pemain</option><option value="present">Hadir</option><option value="absent">Belum hadir</option></select></div>
              {matchError && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{matchError.message}</div>}
              <div className="overflow-x-auto rounded-xl border border-slate-100">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Pemain</th><th className="px-4 py-3">Level</th><th className="px-4 py-3">Kode booking</th><th className="px-4 py-3">Kehadiran</th><th className="px-4 py-3 text-right">Aksi</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {visiblePlayers.map((player) => {
                      const record = attendanceByBooking.get(player.id);
                      const isChecked = record?.status === "checked_in";
                      return <tr key={player.id}>
                        <td className="px-4 py-3"><p className="font-semibold text-[#142b4d]">{player.player_name}</p>{!scoped&&<p className="text-[11px] text-slate-400">{player.whatsapp}</p>}</td>
                        <td className="px-4 py-3"><LevelBadge level={player.level} /></td>
                        <td className="px-4 py-3 text-xs text-slate-600">{player.code}</td>
                        <td className="px-4 py-3">{isChecked ? <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100"><CheckCircle2 className="mr-1 h-3 w-3" />Hadir</Badge> : <Badge variant="outline" className="text-slate-500">Belum hadir</Badge>}</td>
                        <td className="px-4 py-3 text-right">{isChecked
                          ? <Button size="sm" variant="outline" className="h-8 text-xs" disabled={undoCheckIn.isPending} onClick={() => undoCheckIn.mutate(player.id)}>Batalkan check-in</Button>
                          : <Button size="sm" className="h-8 bg-[#0e9aa7] text-xs text-white hover:bg-[#087d88]" disabled={checkIn.isPending} onClick={() => checkIn.mutate(player.id)}>Check-in</Button>}</td>
                      </tr>;
                    })}
                  </tbody>
                </table>
                {!visiblePlayers.length && <p className="p-6 text-center text-sm text-slate-500">{players.data?.length ? "Tidak ada pemain yang sesuai pencarian." : "Belum ada pemain terkonfirmasi untuk jadwal ini."}</p>}
              </div>
              {!attendanceOnly && <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <div><h3 className="font-display text-base font-bold text-[#142b4d]">Matchmaking & jadwal pertandingan</h3><p className="text-xs text-slate-500">Sumber pemain: {checkedCount} peserta yang sudah check-in.</p></div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setSeed((value) => value + 1)} disabled={checkedCount < 4}><Dices className="mr-2 h-4 w-4" />Acak ulang</Button>
                  <Button size="sm" onClick={() => savePlan.mutate()} disabled={checkedCount < 4 || !generated.matches.length || savePlan.isPending} className="bg-[#0f2544] text-white hover:bg-[#19385f]">{savePlan.isPending ? "Menyimpan..." : "Simpan jadwal pertandingan"}</Button>
                </div>
              </div>
              {checkedCount < 4 ? <EmptyState title="Belum cukup pemain hadir" message="Minimal 4 peserta harus check-in untuk membuat pertandingan ganda." /> :
                generated.matches.length ? <div className="grid gap-3 xl:grid-cols-2">
                  {generated.matches.map((match, index) => <MatchCard key={match.id} match={match} index={index} />)}
                </div> : null}
              {generated.waiting.length > 0 && <div className="rounded-xl border border-orange-200 bg-orange-50/60 p-4"><p className="text-sm font-bold text-[#142b4d]">Menunggu giliran ({generated.waiting.length})</p><div className="mt-2 flex flex-wrap gap-2">{generated.waiting.map((player) => <span key={player.id} className="rounded-lg border border-orange-100 bg-white px-3 py-2 text-xs text-slate-700">{player.player_name} · {player.level}</span>)}</div></div>}
              </>}
            </>}
        </CardContent>
      </Card>
      {!attendanceOnly && latestPlan.data && (
        <Card className="rounded-2xl border-slate-200 bg-white shadow-sm">
          <CardHeader><CardTitle className="font-display text-lg text-[#142b4d]">Jadwal pertandingan tersimpan</CardTitle><CardDescription>{latestPlan.data.title} • {formatDate(latestPlan.data.created_at)}</CardDescription></CardHeader>
          <CardContent className="grid gap-3 xl:grid-cols-2">
            {savedMatches.data?.map((match) => <Card key={match.id} className="rounded-xl border-slate-200 shadow-none"><CardHeader className="pb-2"><div className="flex justify-between"><CardTitle className="text-sm">Pertandingan {match.match_no}</CardTitle><Badge variant="outline">{match.court}</Badge></div></CardHeader><CardContent className="grid gap-2 sm:grid-cols-2">{(["A","B"] as const).map((team) => <div key={team} className="rounded-lg bg-slate-50 p-3"><p className="mb-2 text-xs font-bold text-[#142b4d]">Regu {team}</p>{(match.match_players ?? []).filter((item) => item.team === team).sort((a,b) => a.position-b.position).map((item) => <p key={item.booking?.id ?? item.position} className="py-1 text-sm text-slate-700">{item.booking?.player_name ?? "Pemain"}</p>)}</div>)}</CardContent></Card>)}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Metric({ label, value, icon }: { label: string; value: number | undefined; icon: React.ReactNode }) {
  return <Card className="rounded-2xl border-slate-200 bg-white shadow-sm"><CardContent className="flex items-start justify-between p-4"><div><p className="text-xs font-semibold text-slate-600">{label}</p><p className="mt-1 font-display text-3xl font-extrabold text-[#142b4d]">{value === undefined ? "—" : value.toLocaleString("id-ID")}</p></div><span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-50 text-teal-700">{icon}</span></CardContent></Card>;
}
function MatchCard({ match, index }: { match: Match; index: number }) {
  return <Card className="overflow-hidden rounded-xl border-slate-200 shadow-none"><div className="flex items-center justify-between bg-[#142b4d] px-4 py-3 text-white"><div><p className="text-sm font-bold">Pertandingan {index + 1}</p><p className="text-[11px] text-white/70">{match.court}</p></div><Badge className="border-white/20 bg-white/10 text-white">Ganda • 2 vs 2</Badge></div><CardContent className="grid gap-3 p-3 sm:grid-cols-2"><TeamColumn label="Regu A" players={match.teamA} tint="teal" /><TeamColumn label="Regu B" players={match.teamB} tint="orange" /></CardContent></Card>;
}
function TeamColumn({ label, players, tint }: { label: string; players: Player[]; tint: "teal" | "orange" }) {
  return <div className={`rounded-lg border p-3 ${tint === "teal" ? "border-teal-100 bg-teal-50/50" : "border-orange-100 bg-orange-50/50"}`}><p className={`mb-2 text-xs font-extrabold ${tint === "teal" ? "text-teal-800" : "text-orange-800"}`}>{label}</p><div className="space-y-2">{players.map((player) => <div key={player.id} className="rounded-lg border border-white bg-white px-3 py-2"><p className="text-sm font-bold text-[#142b4d]">{player.player_name}</p><div className="mt-1 flex items-center justify-between gap-2"><LevelBadge level={player.level} /><span className="text-[10px] text-slate-400">{player.code}</span></div></div>)}</div></div>;
}
function LevelBadge({ level }: { level: string }) {
  const style = level === "Advance" ? "border-purple-200 bg-purple-50 text-purple-700" : level === "Beginner" ? "border-sky-200 bg-sky-50 text-sky-700" : "border-teal-200 bg-teal-50 text-teal-700";
  return <Badge variant="outline" className={style}>{LEVEL_LABEL[level] ?? level}</Badge>;
}
function EmptyState({ title, message }: { title: string; message: string }) {
  return <div className="rounded-xl border border-dashed border-slate-200 px-5 py-10 text-center"><Swords className="mx-auto h-8 w-8 text-slate-300" /><p className="mt-3 text-sm font-bold text-slate-700">{title}</p><p className="mt-1 text-xs text-slate-500">{message}</p></div>;
}
function ErrorText({ message }: { message: string }) {
  return <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">Gagal memuat data: {message}</div>;
}
