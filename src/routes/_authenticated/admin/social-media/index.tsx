import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, CheckCircle2, Clapperboard, FileImage, Instagram, Plus, RefreshCw, Share2, Sparkles, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/lib/newton-client";

export const Route = createFileRoute("/_authenticated/admin/social-media/")({
  head: () => ({ meta: [
    { title: "Social Media — Newton BC" },
    { name: "description", content: "Kelola konten Instagram dan TikTok Newton Badminton Club." },
    { name: "robots", content: "noindex" },
  ] }),
  component: SocialMediaPage,
});

type SocialAccount = {
  id: string; platform: "instagram" | "tiktok"; username: string;
  display_name: string; connection_status: "disconnected" | "connected" | "expired" | "error";
  profile_image_url: string | null; last_synced_at: string | null;
};
type SocialContent = {
  id: string; title: string; description: string; content_type: "video" | "image" | "carousel";
  approval_status: "draft" | "pending" | "approved" | "rejected"; created_at: string;
};

function SocialMediaPage() {
  const { user, loading } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"overview" | "studio" | "calendar">("overview");
  const [showComposer, setShowComposer] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [contentType, setContentType] = useState<"video" | "image" | "carousel">("video");
  const [notice, setNotice] = useState("");

  const access = useQuery({
    queryKey: ["social-media-admin-access", user?.id],
    enabled: !!user,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", user!.id);
      if (error) throw error;
      return (data ?? []).some((row) => row.role === "admin");
    },
  });

  const accounts = useQuery({
    queryKey: ["social-media-accounts"],
    enabled: access.data === true,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("social_accounts")
        .select("id,platform,username,display_name,connection_status,profile_image_url,last_synced_at")
        .order("platform");
      if (error) throw error;
      return (data ?? []) as SocialAccount[];
    },
  });

  const contents = useQuery({
    queryKey: ["social-media-content"],
    enabled: access.data === true,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("social_content")
        .select("id,title,description,content_type,approval_status,created_at")
        .order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      return (data ?? []) as SocialContent[];
    },
  });

  const createDraft = useMutation({
    mutationFn: async () => {
      if (!title.trim()) throw new Error("Judul konten wajib diisi.");
      const { data, error } = await (supabase as any).from("social_content").insert({
        title: title.trim(), description: description.trim(), content_type: contentType,
        approval_status: "draft", created_by: user?.id,
      }).select("id").single();
      if (error) throw error;
      return data;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["social-media-content"] });
      setTitle(""); setDescription(""); setContentType("video"); setShowComposer(false);
      setNotice("Draft konten berhasil disimpan.");
      setTab("studio");
    },
    onError: (error: Error) => setNotice("Gagal menyimpan draft: " + error.message),
  });

  const accountRows = accounts.data ?? [];
  const contentRows = contents.data ?? [];
  const connectedCount = accountRows.filter((account) => account.connection_status === "connected").length;
  const draftCount = contentRows.filter((content) => content.approval_status === "draft").length;
  const pendingCount = contentRows.filter((content) => content.approval_status === "pending").length;
  const platformAccounts = useMemo(() => ({
    instagram: accountRows.filter((account) => account.platform === "instagram"),
    tiktok: accountRows.filter((account) => account.platform === "tiktok"),
  }), [accountRows]);

  if (loading || access.isLoading) return <div className="min-h-screen bg-[#F4F7FA] p-8 text-sm text-slate-500">Memeriksa akses Admin...</div>;
  if (!user || access.data !== true) return (
    <div className="min-h-screen bg-[#F4F7FA] p-8"><Card className="mx-auto max-w-xl rounded-2xl">
      <CardHeader><CardTitle className="text-[#0F2544]">Akses terbatas</CardTitle><CardDescription>Halaman Social Media hanya tersedia untuk Admin Newton BC.</CardDescription></CardHeader>
      <CardContent><Button asChild><Link to="/admin">Kembali ke Dashboard Admin</Link></Button></CardContent>
    </Card></div>
  );

  return <div className="min-h-screen bg-[#F4F7FA]">
    <div className="mx-auto max-w-[1500px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#0F2544] text-white"><Share2 className="h-6 w-6" /></span>
          <div><p className="text-[11px] font-bold uppercase tracking-[.16em] text-[#0E9AA7]">Newton Badminton Club • Admin Hub</p>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0F2544]">Social Media Workspace</h1>
            <p className="text-sm text-slate-500">Kelola konten Instagram dan TikTok dari satu tempat.</p></div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => { void Promise.all([accounts.refetch(), contents.refetch()]); }} disabled={accounts.isFetching || contents.isFetching} className="bg-white">
            <RefreshCw className={accounts.isFetching || contents.isFetching ? "mr-2 h-4 w-4 animate-spin" : "mr-2 h-4 w-4"} /> Perbarui
          </Button>
          <Button variant="outline" asChild className="bg-white"><Link to="/admin"><ArrowLeft className="mr-2 h-4 w-4" /> Admin Hub</Link></Button>
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        {([{id:"overview",label:"Ringkasan"},{id:"studio",label:"Content Studio"},{id:"calendar",label:"Content Calendar"}] as const).map((item) =>
          <Button key={item.id} size="sm" variant={tab === item.id ? "default" : "outline"}
            onClick={() => setTab(item.id)} className={tab === item.id ? "bg-[#0F2544] text-white" : "bg-white text-slate-600"}>{item.label}</Button>)}
      </div>

      {tab === "overview" && <>
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric title="Akun Terhubung" value={accounts.isLoading ? "—" : String(connectedCount)} detail="Instagram + TikTok" icon={<Share2 />} />
          <Metric title="Total Draft" value={contents.isLoading ? "—" : String(draftCount)} detail="Konten siap dikembangkan" icon={<FileImage />} />
          <Metric title="Menunggu Persetujuan" value={contents.isLoading ? "—" : String(pendingCount)} detail="Perlu ditinjau Admin" icon={<CheckCircle2 />} />
          <Metric title="Total Konten" value={contents.isLoading ? "—" : String(contentRows.length)} detail="30 konten terbaru" icon={<Clapperboard />} />
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <PlatformCard platform="instagram" accounts={platformAccounts.instagram} loading={accounts.isLoading} error={accounts.error?.message} />
          <PlatformCard platform="tiktok" accounts={platformAccounts.tiktok} loading={accounts.isLoading} error={accounts.error?.message} />
        </section>

        <Card className="rounded-2xl border-slate-200 bg-white shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div><CardTitle className="text-[#0F2544]">Aktivitas Konten Terbaru</CardTitle><CardDescription>Draft dan konten yang sedang diproses.</CardDescription></div>
            <Button size="sm" onClick={() => setTab("studio")} className="bg-[#0F2544]">Buka Studio</Button>
          </CardHeader>
          <CardContent>{contents.isLoading ? <LoadingText /> : contents.isError ? <ErrorText message={contents.error.message} /> :
            contentRows.length ? <div className="divide-y divide-slate-100">{contentRows.slice(0,5).map((item) => <ContentRow key={item.id} item={item} />)}</div> :
            <EmptyState title="Belum ada konten" detail="Mulai dengan membuat draft konten pertama Newton BC." onCreate={() => setShowComposer(true)} />}
          </CardContent>
        </Card>
      </>}

      {tab === "studio" && <Card className="rounded-2xl border-slate-200 bg-white shadow-sm">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3"><div><CardTitle className="text-[#0F2544]">Content Studio</CardTitle><CardDescription>Buat dan kelola ide konten sebelum proses publikasi.</CardDescription></div>
          <Button onClick={() => { setNotice(""); setShowComposer(true); }} className="bg-[#F27405] text-white hover:bg-orange-600"><Plus className="mr-2 h-4 w-4" /> Buat Konten</Button></CardHeader>
        <CardContent>{notice && <p className="mb-3 rounded-lg bg-teal-50 p-3 text-sm text-teal-800">{notice}</p>}
          {contents.isLoading ? <LoadingText /> : contents.isError ? <ErrorText message={contents.error.message} /> :
            contentRows.length ? <div className="divide-y divide-slate-100">{contentRows.map((item) => <ContentRow key={item.id} item={item} />)}</div> :
            <EmptyState title="Studio masih kosong" detail="Buat draft pertama untuk memulai kalender konten Newton BC." onCreate={() => setShowComposer(true)} />}
        </CardContent>
      </Card>}

      {tab === "calendar" && <Card className="rounded-2xl border-slate-200 bg-white shadow-sm">
        <CardHeader><CardTitle className="flex items-center gap-2 text-[#0F2544]"><CalendarDays className="h-5 w-5 text-[#0E9AA7]" /> Content Calendar</CardTitle>
          <CardDescription>Kerangka kalender editorial untuk Instagram dan TikTok.</CardDescription></CardHeader>
        <CardContent><div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
          <CalendarDays className="mx-auto h-9 w-9 text-slate-400" /><h3 className="mt-3 font-bold text-[#0F2544]">Penjadwalan publikasi disiapkan pada tahap berikutnya</h3>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-500">Fondasi database saat ini sudah menyimpan konten dan status per platform, tetapi belum memiliki kolom waktu tayang dan antrean publikasi. Kalender akan diaktifkan setelah migrasi scheduler agar tanggal dan status publikasi tercatat dengan benar.</p>
          <Button className="mt-4 bg-[#0F2544]" onClick={() => setTab("studio")}>Kelola Draft Konten</Button>
        </div></CardContent>
      </Card>}

      {showComposer && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowComposer(false); }}>
        <Card className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-xl">
          <CardHeader><CardTitle className="text-[#0F2544]">Buat Draft Konten</CardTitle><CardDescription>Draft disimpan di database Social Media dan belum dipublikasikan.</CardDescription></CardHeader>
          <CardContent><form className="space-y-4" onSubmit={(event) => { event.preventDefault(); createDraft.mutate(); }}>
            <div className="space-y-2"><Label htmlFor="social-title">Judul Konten</Label><Input id="social-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Contoh: Keseruan Mabar Akhir Pekan" required /></div>
            <div className="space-y-2"><Label htmlFor="social-description">Deskripsi / Catatan Ide</Label><Textarea id="social-description" rows={4} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Tuliskan brief, pesan utama, dan ide caption..." /></div>
            <div className="space-y-2"><Label htmlFor="social-type">Format Konten</Label><select id="social-type" value={contentType} onChange={(event) => setContentType(event.target.value as typeof contentType)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="video">Video / Reels / TikTok</option><option value="image">Gambar</option><option value="carousel">Carousel</option></select></div>
            {createDraft.isError && <p className="text-sm text-red-600">{createDraft.error.message}</p>}
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setShowComposer(false)}>Batal</Button><Button type="submit" disabled={createDraft.isPending} className="bg-[#0F2544]">{createDraft.isPending ? "Menyimpan..." : "Simpan Draft"}</Button></div>
          </form></CardContent>
        </Card>
      </div>}
    </div>
  </div>;
}

function Metric({title,value,detail,icon}:{title:string;value:string;detail:string;icon:ReactNode}) {
  return <Card className="rounded-2xl border-slate-200 bg-white shadow-sm"><CardContent className="flex items-start justify-between p-5"><div><p className="text-xs font-semibold text-slate-500">{title}</p><p className="mt-2 text-3xl font-extrabold text-[#0F2544]">{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></div><span className="rounded-xl bg-teal-50 p-3 text-[#0E9AA7]">{icon}</span></CardContent></Card>;
}
function PlatformCard({platform,accounts,loading,error}:{platform:"instagram"|"tiktok";accounts:SocialAccount[];loading:boolean;error?:string}) {
  const isInstagram=platform==="instagram";const Icon=isInstagram?Instagram:Video;const label=isInstagram?"Instagram":"TikTok";
  const connected=accounts.some((account)=>account.connection_status==="connected");
  const state=connected?"Terhubung":accounts.some((account)=>account.connection_status==="expired")?"Token kedaluwarsa":accounts.some((account)=>account.connection_status==="error")?"Perlu diperiksa":"Belum terhubung";
  return <Card className="rounded-2xl border-slate-200 bg-white shadow-sm"><CardContent className="flex items-start gap-4 p-5"><span className={isInstagram?"rounded-2xl bg-pink-50 p-3 text-pink-600":"rounded-2xl bg-slate-100 p-3 text-slate-800"}><Icon className="h-6 w-6"/></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-[#0F2544]">{label}</h3><Badge variant="outline" className={connected?"border-emerald-200 bg-emerald-50 text-emerald-800":state==="Perlu diperiksa"||state==="Token kedaluwarsa"?"border-orange-200 bg-orange-50 text-orange-800":"border-slate-200 bg-slate-50 text-slate-700"}>{state}</Badge></div>
    {loading?<LoadingText/>:error?<ErrorText message={error}/>:accounts.length?<div className="mt-2 space-y-1">{accounts.map((account)=><p key={account.id} className="text-sm text-slate-600">{account.display_name||account.username||"Akun"} • {({connected:"Terhubung",disconnected:"Belum terhubung",expired:"Token kedaluwarsa",error:"Perlu diperiksa"} as Record<string,string>)[account.connection_status]??account.connection_status}</p>)}</div>:<p className="mt-2 text-sm text-slate-500">Belum ada akun yang didaftarkan. Hubungkan akun melalui tahap integrasi OAuth berikutnya.</p>}
    <p className="mt-3 text-xs text-slate-400">Integrasi resmi platform • token disimpan di backend</p></div></CardContent></Card>;
}
function ContentRow({item}:{item:SocialContent}) {
  const status:Record<string,string>={draft:"Draft",pending:"Menunggu persetujuan",approved:"Disetujui",rejected:"Perlu revisi"};
  const type:Record<string,string>={video:"Video",image:"Gambar",carousel:"Carousel"};
  return <div className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="flex min-w-0 items-center gap-3"><span className="rounded-xl bg-slate-100 p-2 text-slate-500">{item.content_type==="video"?<Video className="h-4 w-4"/>:<FileImage className="h-4 w-4"/>}</span><div className="min-w-0"><p className="truncate text-sm font-semibold text-[#0F2544]">{item.title}</p><p className="text-xs text-slate-500">{type[item.content_type]??item.content_type} • {new Date(item.created_at).toLocaleDateString("id-ID")}</p></div></div><Badge variant="outline">{status[item.approval_status]??item.approval_status}</Badge></div>;
}
function EmptyState({title,detail,onCreate}:{title:string;detail:string;onCreate:()=>void}) {
  return <div className="py-12 text-center"><Sparkles className="mx-auto h-9 w-9 text-slate-300"/><p className="mt-3 font-semibold text-[#0F2544]">{title}</p><p className="mt-1 text-sm text-slate-500">{detail}</p><Button onClick={onCreate} className="mt-4 bg-[#F27405] text-white"><Plus className="mr-2 h-4 w-4"/>Buat Draft</Button></div>;
}
function LoadingText(){return <p className="py-4 text-sm text-slate-500">Memuat data...</p>;}
function ErrorText({message}:{message:string}){return <p className="py-3 text-sm text-red-600">Gagal memuat data: {message}</p>;}
