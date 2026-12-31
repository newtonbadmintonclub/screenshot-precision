import { AdminEnvironmentGate } from "@/components/admin/AdminEnvironmentGate";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, CheckCircle2, Clapperboard, Clock3, FileImage, Instagram, Plus, RefreshCw, Share2, Sparkles, Video } from "lucide-react";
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
  component: () => <AdminEnvironmentGate><SocialMediaPage/></AdminEnvironmentGate>,
});

type Platform = "instagram" | "tiktok";
type SocialAccount = {
  id: string; platform: Platform; username: string; display_name: string;
  connection_status: "disconnected" | "connected" | "expired" | "error";
  profile_image_url: string | null; last_synced_at: string | null;
};
type SocialContent = {
  id: string; title: string; description: string; content_type: "video" | "image" | "carousel";
  approval_status: "draft" | "pending" | "approved" | "rejected"; created_at: string;
};
type PlatformPost = {
  id: string; content_id: string; account_id: string; caption: string;
  publish_status: string; scheduled_at: string | null; last_error: string | null;
};

function SocialMediaPage() {
  const { user, loading } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"overview" | "studio" | "calendar">("overview");
  const [showComposer, setShowComposer] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [contentType, setContentType] = useState<"video" | "image" | "carousel">("video");
  const [instagramCaption, setInstagramCaption] = useState("");
  const [tiktokCaption, setTiktokCaption] = useState("");
  const [scheduleAt, setScheduleAt] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [notice, setNotice] = useState("");

  const access = useQuery({
    queryKey: ["social-media-admin-access", user?.id], enabled: !!user, retry: false, refetchInterval:15000,
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", user!.id);
      if (error) throw error;
      return (data ?? []).some((row) => row.role === "admin");
    },
  });

  const accounts = useQuery({
    queryKey: ["social-media-accounts"], enabled: access.data === true && !access.isError,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("social_accounts")
        .select("id,platform,username,display_name,connection_status,profile_image_url,last_synced_at").order("platform");
      if (error) throw error;
      return (data ?? []) as SocialAccount[];
    },
  });

  const contents = useQuery({
    queryKey: ["social-media-content"], enabled: access.data === true && !access.isError,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("social_content")
        .select("id,title,description,content_type,approval_status,created_at")
        .order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return (data ?? []) as SocialContent[];
    },
  });

  const platformPosts = useQuery({
    queryKey: ["social-media-platform-posts"], enabled: access.data === true && !access.isError,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("social_content_platforms")
        .select("id,content_id,account_id,caption,publish_status,scheduled_at,last_error")
        .order("scheduled_at", { ascending: true }).limit(100);
      if (error) throw error;
      return (data ?? []) as PlatformPost[];
    },
  });

  const createDraft = useMutation({
    mutationFn: async () => {
      if (!title.trim()) throw new Error("Judul konten wajib diisi.");
      if (!accounts.data?.length) throw new Error("Akun platform belum tersedia. Muat ulang halaman.");
      if (scheduleAt && new Date(scheduleAt).getTime() <= Date.now()) throw new Error("Waktu publikasi harus berada di masa depan.");
      if (selectedFile) {
        const allowed = ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime"];
        if (!allowed.includes(selectedFile.type)) throw new Error("Format file harus JPG, PNG, WEBP, MP4, atau MOV.");
        if (selectedFile.size > 100 * 1024 * 1024) throw new Error("Ukuran file maksimal 100 MB.");
      }

      const { data: content, error: contentError } = await (supabase as any).from("social_content").insert({
        title: title.trim(), description: description.trim(), content_type: contentType,
        approval_status: "draft", created_by: user?.id,
      }).select("id").single();
      if (contentError) throw contentError;

      let uploadedPath: string | null = null;
      try {
        const posts = accounts.data.map((account) => ({
          content_id: content.id,
          account_id: account.id,
          caption: account.platform === "instagram" ? instagramCaption.trim() : tiktokCaption.trim(),
          publish_status: scheduleAt ? "scheduled" : "draft",
          scheduled_at: scheduleAt ? new Date(scheduleAt).toISOString() : null,
          next_attempt_at: null,
          scheduled_by: scheduleAt ? user?.id : null,
          idempotency_key: scheduleAt ? crypto.randomUUID() : null,
        }));
        const { error: postError } = await (supabase as any).from("social_content_platforms").insert(posts);
        if (postError) throw postError;

        if (selectedFile) {
          const safeName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, "-");
          uploadedPath = content.id + "/" + crypto.randomUUID() + "-" + safeName;
          const { error: uploadError } = await supabase.storage.from("social-media").upload(uploadedPath, selectedFile, {
            contentType: selectedFile.type, cacheControl: "3600", upsert: false,
          });
          if (uploadError) throw uploadError;
          const { error: assetError } = await (supabase as any).from("social_media_assets").insert({
            content_id: content.id, storage_path: uploadedPath, file_name: selectedFile.name,
            mime_type: selectedFile.type, file_size: selectedFile.size,
            asset_type: selectedFile.type.startsWith("image/") ? "image" : "video",
            alt_text: "", sort_order: 0, metadata: {},
          });
          if (assetError) {
            await supabase.storage.from("social-media").remove([uploadedPath]);
            throw assetError;
          }
        }
      } catch (error) {
        await (supabase as any).from("social_content").delete().eq("id", content.id);
        throw error;
      }
      return content.id;
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["social-media-content"] }),
        qc.invalidateQueries({ queryKey: ["social-media-platform-posts"] }),
      ]);
      setTitle(""); setDescription(""); setContentType("video");
      setInstagramCaption(""); setTiktokCaption(""); setScheduleAt(""); setSelectedFile(null);
      setShowComposer(false); setNotice("Konten berhasil disimpan ke Content Studio.");
      setTab(scheduleAt ? "calendar" : "studio");
    },
    onError: (error: Error) => setNotice("Gagal menyimpan konten: " + error.message),
  });

  const accountRows = accounts.data ?? [];
  const contentRows = contents.data ?? [];
  const postRows = platformPosts.data ?? [];
  const connectedCount = accountRows.filter((account) => account.connection_status === "connected").length;
  const draftCount = postRows.filter((post) => post.publish_status === "draft").length;
  const scheduledCount = postRows.filter((post) => post.publish_status === "scheduled").length;
  const platformAccounts = useMemo(() => ({
    instagram: accountRows.filter((account) => account.platform === "instagram"),
    tiktok: accountRows.filter((account) => account.platform === "tiktok"),
  }), [accountRows]);
  const contentById = useMemo(() => new Map(contentRows.map((content) => [content.id, content])), [contentRows]);
  const accountById = useMemo(() => new Map(accountRows.map((account) => [account.id, account])), [accountRows]);

  if (loading || access.isLoading) return <div className="min-h-screen bg-[#F4F7FA] p-8 text-sm text-slate-500">Memeriksa akses Admin...</div>;
  if (!user || access.isError || access.data !== true) return (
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
          <Button variant="outline" onClick={() => { void Promise.all([accounts.refetch(), contents.refetch(), platformPosts.refetch()]); }}
            disabled={accounts.isFetching || contents.isFetching || platformPosts.isFetching} className="bg-white">
            <RefreshCw className="mr-2 h-4 w-4" /> Perbarui
          </Button>
          <Button variant="outline" asChild className="bg-white"><Link to="/admin"><ArrowLeft className="mr-2 h-4 w-4" /> Admin Hub</Link></Button>
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        {([{id:"overview",label:"Ringkasan"},{id:"studio",label:"Content Studio"},{id:"calendar",label:"Content Calendar"}] as const).map((item) =>
          <Button key={item.id} size="sm" variant={tab === item.id ? "default" : "outline"}
            onClick={() => setTab(item.id)} className={tab === item.id ? "bg-[#0F2544] text-white" : "bg-white text-slate-600"}>{item.label}</Button>)}
      </div>

      {notice && <p className="rounded-xl border border-teal-100 bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}

      {tab === "overview" && <>
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric title="Akun Terhubung" value={accounts.isLoading ? "—" : String(connectedCount)} detail="Instagram + TikTok" icon={<Share2 />} />
          <Metric title="Konten Draft" value={platformPosts.isLoading ? "—" : String(draftCount)} detail="Per platform" icon={<FileImage />} />
          <Metric title="Terjadwal" value={platformPosts.isLoading ? "—" : String(scheduledCount)} detail="Menunggu waktu publikasi" icon={<Clock3 />} />
          <Metric title="Total Konten" value={contents.isLoading ? "—" : String(contentRows.length)} detail="50 konten terbaru" icon={<Clapperboard />} />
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
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3"><div><CardTitle className="text-[#0F2544]">Content Studio</CardTitle><CardDescription>Media bersama, caption terpisah, dan jadwal per platform.</CardDescription></div>
          <Button onClick={() => { setNotice(""); setShowComposer(true); }} className="bg-[#F27405] text-white hover:bg-orange-600"><Plus className="mr-2 h-4 w-4" /> Buat Konten</Button></CardHeader>
        <CardContent>{contents.isLoading || platformPosts.isLoading ? <LoadingText /> : contents.isError ? <ErrorText message={contents.error.message} /> :
          contentRows.length ? <div className="divide-y divide-slate-100">{contentRows.map((item) => {
            const posts = postRows.filter((post) => post.content_id === item.id);
            return <div key={item.id} className="py-3"><ContentRow item={item} />
              <div className="ml-12 mt-1 grid gap-2 sm:grid-cols-2">{posts.map((post) => <div key={post.id} className="rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <p className="font-semibold text-[#0F2544]">{accountById.get(post.account_id)?.platform === "instagram" ? "Instagram" : "TikTok"} • {post.publish_status === "scheduled" ? "Terjadwal" : "Draft"}</p>
                <p className="mt-1 line-clamp-2 text-slate-600">{post.caption || "Caption belum diisi."}</p>
              </div>)}</div>
            </div>;
          })}</div> : <EmptyState title="Studio masih kosong" detail="Buat draft pertama untuk memulai kalender konten Newton BC." onCreate={() => setShowComposer(true)} />}
        </CardContent>
      </Card>}

      {tab === "calendar" && <Card className="rounded-2xl border-slate-200 bg-white shadow-sm">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3"><div><CardTitle className="flex items-center gap-2 text-[#0F2544]"><CalendarDays className="h-5 w-5 text-[#0E9AA7]" /> Content Calendar</CardTitle>
          <CardDescription>Jadwal disimpan per akun/platform dan diproses oleh worker backend.</CardDescription></div>
          <Badge variant="outline">{scheduledCount} terjadwal</Badge></CardHeader>
        <CardContent>{platformPosts.isLoading ? <LoadingText /> : platformPosts.isError ? <ErrorText message={platformPosts.error.message} /> :
          postRows.filter((post) => post.publish_status === "scheduled").length ? <div className="divide-y divide-slate-100">
            {postRows.filter((post) => post.publish_status === "scheduled").map((post) => {
              const account = accountById.get(post.account_id);
              return <div key={post.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                <div><p className="font-semibold text-[#0F2544]">{contentById.get(post.content_id)?.title ?? "Konten"}</p>
                  <p className="mt-1 text-xs text-slate-500">{account?.platform === "instagram" ? "Instagram" : "TikTok"} • {post.scheduled_at ? new Date(post.scheduled_at).toLocaleString("id-ID", { dateStyle:"medium", timeStyle:"short" }) : "Belum ada waktu"}</p>
                  {post.last_error && <p className="mt-2 max-w-2xl text-xs text-amber-700">{post.last_error}</p>}</div>
                <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800">Menunggu publikasi</Badge>
              </div>;
            })}
          </div> : <EmptyState title="Belum ada jadwal" detail="Buat konten dan tentukan waktu tayang untuk menambahkannya ke kalender." onCreate={() => setShowComposer(true)} />}
          <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-500">Worker berjalan setiap menit. Saat ini ia menjaga antrean dan menunda pemrosesan jika OAuth atau adapter API resmi belum aktif. Tidak ada posting otomatis sebelum integrasi platform diverifikasi.</p>
        </CardContent>
      </Card>}

      {showComposer && <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowComposer(false); }}>
        <Card className="my-6 max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-xl">
          <CardHeader><CardTitle className="text-[#0F2544]">Buat Konten Social Media</CardTitle><CardDescription>Unggah media sekali, lalu siapkan caption dan jadwal masing-masing platform.</CardDescription></CardHeader>
          <CardContent><form className="space-y-5" onSubmit={(event) => { event.preventDefault(); createDraft.mutate(); }}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="social-title">Judul Konten</Label><Input id="social-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Contoh: Keseruan Mabar Akhir Pekan" required /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="social-description">Brief / Deskripsi</Label><Textarea id="social-description" rows={2} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Pesan utama atau arahan kreatif..." /></div>
              <div className="space-y-2"><Label htmlFor="social-type">Format Konten</Label><select id="social-type" value={contentType} onChange={(event) => setContentType(event.target.value as typeof contentType)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="video">Video / Reels / TikTok</option><option value="image">Gambar</option><option value="carousel">Carousel</option></select></div>
              <div className="space-y-2"><Label htmlFor="social-media-file">Media (maks. 100 MB)</Label><Input id="social-media-file" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)} className="pt-2" />
                <p className="text-xs text-slate-500">{selectedFile ? selectedFile.name + " • " + (selectedFile.size / 1024 / 1024).toFixed(1) + " MB" : "JPG, PNG, WEBP, MP4, MOV. Disimpan di bucket privat."}</p></div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-pink-100 p-4"><div className="flex items-center gap-2 font-semibold text-[#0F2544]"><Instagram className="h-4 w-4 text-pink-600" /> Caption Instagram</div>
                <Textarea rows={6} value={instagramCaption} onChange={(event) => setInstagramCaption(event.target.value)} placeholder="Tulis caption khusus Instagram..." />
                <p className="text-right text-xs text-slate-400">{instagramCaption.length} karakter</p></div>
              <div className="space-y-2 rounded-xl border border-slate-200 p-4"><div className="flex items-center gap-2 font-semibold text-[#0F2544]"><Video className="h-4 w-4" /> Caption TikTok</div>
                <Textarea rows={6} value={tiktokCaption} onChange={(event) => setTiktokCaption(event.target.value)} placeholder="Tulis caption khusus TikTok..." />
                <p className="text-right text-xs text-slate-400">{tiktokCaption.length} karakter</p></div>
            </div>
            <div className="space-y-2 rounded-xl bg-slate-50 p-4"><Label htmlFor="social-schedule">Jadwalkan Publikasi (opsional)</Label>
              <Input id="social-schedule" type="datetime-local" min={new Date().toISOString().slice(0,16)} value={scheduleAt} onChange={(event) => setScheduleAt(event.target.value)} />
              <p className="text-xs leading-relaxed text-slate-500">Waktu mengikuti zona perangkat. Jadwal disimpan terpisah untuk Instagram dan TikTok. Publikasi otomatis menunggu koneksi OAuth dan adapter resmi.</p></div>
            {createDraft.isError && <p className="text-sm text-red-600">{createDraft.error.message}</p>}
            <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" onClick={() => setShowComposer(false)}>Batal</Button>
              <Button type="submit" disabled={createDraft.isPending} className="bg-[#0F2544]">{createDraft.isPending ? "Menyimpan..." : scheduleAt ? "Simpan Jadwal" : "Simpan Draft"}</Button></div>
          </form></CardContent>
        </Card>
      </div>}
    </div>
  </div>;
}


function PlatformCaptionEditor({post,platform,onSaved}:{post:PlatformPost;platform:Platform;onSaved:()=>void}) {
  const [caption,setCaption] = useState(post.caption);
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await (supabase as any).from("social_content_platforms")
        .update({ caption: caption.trim(), updated_at: new Date().toISOString() }).eq("id",post.id);
      if (error) throw error;
    },
    onSuccess: onSaved,
  });
  return <div className="rounded-lg border border-slate-200 bg-white p-3">
    <div className="mb-2 flex items-center justify-between gap-2">
      <p className="text-xs font-bold text-[#0F2544]">{platform === "instagram" ? "Caption Instagram" : "Caption TikTok"} • {post.publish_status === "scheduled" ? "Terjadwal" : "Draft"}</p>
      <Badge variant="outline">{post.publish_status === "scheduled" ? "Antrean" : "Draft"}</Badge>
    </div>
    <Textarea rows={3} value={caption} onChange={(event)=>setCaption(event.target.value)} className="bg-slate-50 text-xs" placeholder="Tulis caption untuk platform ini..." />
    {post.last_error && <p className="mt-2 text-xs text-amber-700">{post.last_error}</p>}
    <div className="mt-2 flex justify-end"><Button size="sm" variant="outline" disabled={save.isPending || caption === post.caption} onClick={()=>save.mutate()}>{save.isPending ? "Menyimpan..." : "Simpan Caption"}</Button></div>
    {save.isError && <p className="mt-1 text-xs text-red-600">{save.error.message}</p>}
  </div>;
}

function Metric({title,value,detail,icon}:{title:string;value:string;detail:string;icon:ReactNode}) {
  return <Card className="rounded-2xl border-slate-200 bg-white shadow-sm"><CardContent className="flex items-start justify-between p-5"><div><p className="text-xs font-semibold text-slate-500">{title}</p><p className="mt-2 text-3xl font-extrabold text-[#0F2544]">{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></div><span className="rounded-xl bg-teal-50 p-3 text-[#0E9AA7]">{icon}</span></CardContent></Card>;
}
function PlatformCard({platform,accounts,loading,error}:{platform:Platform;accounts:SocialAccount[];loading:boolean;error?:string | undefined}) {
  const isInstagram=platform==="instagram";const Icon=isInstagram?Instagram:Video;const label=isInstagram?"Instagram":"TikTok";
  const [connecting,setConnecting]=useState(false);const [connectError,setConnectError]=useState("");
  const connected=accounts.some((account)=>account.connection_status==="connected");
  const state=connected?"Terhubung":accounts.some((account)=>account.connection_status==="expired")?"Token kedaluwarsa":accounts.some((account)=>account.connection_status==="error")?"Perlu diperiksa":"Belum terhubung";
  const connect=async()=>{
    setConnecting(true);setConnectError("");
    try{
      const {data,error}=await supabase.functions.invoke("social-oauth",{body:{action:"start",platform}});
      if(error) throw error;
      if(!data?.authorization_url) throw new Error(data?.error??"URL otorisasi tidak diterima.");
      window.location.assign(data.authorization_url);
    }catch(e){setConnectError(e instanceof Error?e.message:"Gagal memulai koneksi OAuth.");setConnecting(false);}
  };
  return <Card className="rounded-2xl border-slate-200 bg-white shadow-sm"><CardContent className="flex items-start gap-4 p-5"><span className={isInstagram?"rounded-2xl bg-pink-50 p-3 text-pink-600":"rounded-2xl bg-slate-100 p-3 text-slate-800"}><Icon className="h-6 w-6"/></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-[#0F2544]">{label}</h3><Badge variant="outline" className={connected?"border-emerald-200 bg-emerald-50 text-emerald-800":state==="Perlu diperiksa"||state==="Token kedaluwarsa"?"border-orange-200 bg-orange-50 text-orange-800":"border-slate-200 bg-slate-50 text-slate-700"}>{state}</Badge></div>
    {loading?<LoadingText/>:error?<ErrorText message={error}/>:accounts.length?<div className="mt-2 space-y-1">{accounts.map((account)=><p key={account.id} className="text-sm text-slate-600">{account.display_name||account.username||"Akun"} • {({connected:"Terhubung",disconnected:"Belum terhubung",expired:"Token kedaluwarsa",error:"Perlu diperiksa"} as Record<string,string>)[account.connection_status]??account.connection_status}</p>)}</div>:<p className="mt-2 text-sm text-slate-500">Akun belum didaftarkan.</p>}
    <div className="mt-3 flex flex-wrap items-center gap-2"><Button size="sm" onClick={connect} disabled={connecting||loading} className={isInstagram?"bg-gradient-to-r from-pink-600 to-orange-500 text-white":"bg-[#0F2544] text-white"}>{connecting?"Mengalihkan...":connected?"Hubungkan ulang":"Hubungkan akun resmi"}</Button><p className="text-xs text-slate-400">OAuth resmi • token terenkripsi di backend</p></div>
    {connectError&&<p className="mt-2 text-xs text-red-600">{connectError}</p>}</div></CardContent></Card>;
}
function ContentRow({item}:{item:SocialContent}) {
  const status:Record<string,string>={draft:"Draft",pending:"Menunggu persetujuan",approved:"Disetujui",rejected:"Perlu revisi"};
  const type:Record<string,string>={video:"Video",image:"Gambar",carousel:"Carousel"};
  return <div className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="flex min-w-0 items-center gap-3"><span className="rounded-xl bg-slate-100 p-2 text-slate-500">{item.content_type==="video"?<Video className="h-4 w-4"/>:<FileImage className="h-4 w-4"/>}</span><div className="min-w-0"><p className="truncate text-sm font-semibold text-[#0F2544]">{item.title}</p><p className="text-xs text-slate-500">{type[item.content_type]??item.content_type} • {new Date(item.created_at).toLocaleDateString("id-ID")}</p></div></div><Badge variant="outline">{status[item.approval_status]??item.approval_status}</Badge></div>;
}
function EmptyState({title,detail,onCreate}:{title:string;detail:string;onCreate:()=>void}) {
  return <div className="py-12 text-center"><Sparkles className="mx-auto h-9 w-9 text-slate-300"/><p className="mt-3 font-semibold text-[#0F2544]">{title}</p><p className="mt-1 text-sm text-slate-500">{detail}</p><Button onClick={onCreate} className="mt-4 bg-[#F27405] text-white"><Plus className="mr-2 h-4 w-4"/>Buat Konten</Button></div>;
}
function LoadingText(){return <p className="py-4 text-sm text-slate-500">Memuat data...</p>;}
function ErrorText({message}:{message:string}){return <p className="py-3 text-sm text-red-600">Gagal memuat data: {message}</p>;}
