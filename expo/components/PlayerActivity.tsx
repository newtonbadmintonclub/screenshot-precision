import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";
import { AppState } from "react-native";
import { watchPlayerUpdates, useSession } from "@/lib/newton-auth";
import { PushControl } from "./PushControl";
import { useState } from "react";
import { Image, Pressable, View } from "react-native";
import { useApi } from "@/lib/use-api";
import {
  createPlayerPhotoUpload,
  getPlayerActivity,
  getPlayerInbox,
  getPlayerPhoto,
  markPlayerMessageRead,
} from "@/lib/api.gen";
import { mobileConfig } from "@/lib/newton-config.runtime";
import { pickProof } from "@/lib/pick-proof";
import { proofType } from "@/lib/proof-format";
import { Text } from "./ui/Text";
import { LoadError } from "./Screen";

function time(iso: string) {
  return (
    new Date(iso).toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }) + " WIB"
  );
}

export function PlayerPhoto({ id, name }: { id: string; name: string }) {
  const photo = useApi(getPlayerPhoto, "Foto Pemain");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function choose() {
    if (busy || !mobileConfig.ok) return;
    setBusy(true);
    setError("");
    try {
      const file = await pickProof();
      if (!file) return;
      if (!file.size || file.size > 2097152) return setError("Maks. 2 MB");
      const body = await file.arrayBuffer();
      const contentType = proofType(new Uint8Array(body));
      const { uploadUrl } = await createPlayerPhotoUpload({ contentType });
      const url = new URL(uploadUrl);
      if (
        url.origin !== new URL(mobileConfig.supabaseUrl).origin ||
        url.pathname !== "/storage/v1/object/upload/sign/player-photos/" + id + "/avatar" ||
        !url.searchParams.get("token")
      )
        throw Error();
      const response = await fetch(url.href, {
        method: "PUT",
        body,
        headers: { "Content-Type": contentType, apikey: mobileConfig.publishableKey },
      });
      if (!response.ok) throw Error();
      await photo.retry();
    } catch {
      setError("Gagal. Coba lagi");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Ubah foto Pemain, JPG atau PNG maksimal 2 MB"
      className="items-center gap-stack"
      disabled={busy}
      onPress={choose}
    >
      {photo.data?.url ? (
        <Image
          source={{ uri: photo.data.url }}
          style={{ width: 54, height: 54, borderRadius: 27 }}
        />
      ) : (
        <View className="size-[54px] items-center justify-center rounded-full bg-[#91EBE7]">
          <Text className="font-display text-[21px] text-[#0F2544]">
            {(name.trim() || "Pemain")
              .split(/\s+/)
              .slice(0, 2)
              .map((n) => n[0])
              .join("")
              .toUpperCase()}
          </Text>
        </View>
      )}
      <Text className="text-[12px] text-white">{busy ? "Mengunggah…" : error || "Ubah foto"}</Text>
      {photo.error && (
        <Text onPress={photo.retry} className="text-white">
          Coba lagi
        </Text>
      )}
    </Pressable>
  );
}

const labels: Record<string, string> = {
  planned: "Terjadwal",
  in_progress: "Sedang bermain",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

export function PlayerActivity() {
  const { data, error, retry, loading } = useApi(getPlayerActivity, "Aktivitas Pemain");
  useLiveRefresh(retry);
  const [expanded, setExpanded] = useState(false);
  return (
    <View className="mt-item gap-stack rounded-card bg-card p-inset">
      <Text className="font-heading text-[17px]">Kehadiran dan pertandingan</Text>
      {error ? (
        <LoadError message={error} onRetry={retry} />
      ) : loading || !data ? (
        <Text>Memuat aktivitas…</Text>
      ) : (
        <>
          <Text className="font-heading">Hasil pertandingan</Text>
          <Text>
            {data.wins + data.losses} partai · {data.wins} menang · {data.losses} kalah
          </Text>
          <Text>
            Persentase menang ·{" "}
            {data.wins + data.losses
              ? Math.round((data.wins * 100) / (data.wins + data.losses)) + "%"
              : "Belum ada skor"}
          </Text>
          {data.results.slice(0, expanded ? 10 : 1).map((r) => (
            <View key={r.id} className="rounded-control bg-secondary p-item">
              <Text className="font-heading">
                {r.won ? "Menang" : "Kalah"} · {r.own}–{r.other}
              </Text>
              <Text>
                {r.title} · Partai {r.number}
              </Text>
              <Text>{time(r.start)}</Text>
            </View>
          ))}
          <Text className="font-display text-[23px]">{data.total} sesi dihadiri</Text>
          {data.visits.slice(0, expanded ? 10 : 1).map((v) => (
            <View key={v.id}>
              <Text>{v.title}</Text>
              <Text className="text-muted-foreground">Hadir · {time(v.at)}</Text>
            </View>
          ))}
          {(data.visits.length > 1 || data.results.length > 1) && (
            <Text onPress={() => setExpanded(!expanded)} className="text-primary">
              {expanded ? "Ringkas" : "Lihat riwayat terbaru"}
            </Text>
          )}
          <Text className="font-heading">Jadwal saya</Text>
          {!data.games.length && <Text>Belum ada pertandingan mulai hari ini.</Text>}
          {data.games.map((g) => {
            const names = (partner: boolean) =>
              g.players
                ?.filter((p) => p.partner === partner)
                .map((p) => p.initials)
                .join(" & ") || "—";
            return (
              <View className="gap-stack rounded-control bg-secondary p-item" key={g.id}>
                <Text className="font-heading">
                  {g.title} · {labels[g.status] ?? "Belum diketahui"}
                </Text>
                <Text>
                  Partai {g.number} · {g.court}
                </Text>
                <Text>
                  {g.scheduled ? "Bermain" : "Sesi mulai"} · {time(g.scheduled ?? g.start)}
                </Text>
                <Text>
                  Pasangan {names(true)} · Lawan {names(false)}
                </Text>
              </View>
            );
          })}
          <Text accessibilityRole="button" onPress={retry} className="text-primary">
            Perbarui jadwal
          </Text>
        </>
      )}
    </View>
  );
}

export function PlayerInbox() {
  const { data, error, retry } = useApi(getPlayerInbox, "Notifikasi");
  useLiveRefresh(retry);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  async function read(id: string) {
    setBusy(true);
    setFailed(false);
    try {
      await markPlayerMessageRead({ id });
      await retry();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View className="mt-item gap-stack rounded-card bg-card p-inset">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
      >
        <Text className="font-heading text-[17px]">
          Notifikasi{" "}
          {data ? "· " + data.items.filter((i) => !i.is_read).length + " belum dibaca" : ""}
        </Text>
        <Text className="text-primary">{open ? "Tutup" : "Lihat pesan terbaru"}</Text>
      </Pressable>
      {error && <LoadError message={error} onRetry={retry} />}
      {open && <PushControl />}
      {open &&
        !error &&
        (!data ? (
          <Text>Memuat pesan…</Text>
        ) : !data.items.length ? (
          <Text>Belum ada pesan.</Text>
        ) : (
          data.items.map((i) => (
            <View key={i.id} className="gap-stack border-t border-border py-item">
              <Text className="font-heading">{i.title}</Text>
              <Text>{i.message}</Text>
              <Text className="text-muted-foreground">{time(i.created_at)}</Text>
              {!i.is_read && (
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => read(i.id)}>
                  <Text className="text-primary">Tandai sudah dibaca</Text>
                </Pressable>
              )}
            </View>
          ))
        ))}
      {failed && <Text>Status baca gagal disimpan. Coba lagi.</Text>}
    </View>
  );
}

function useLiveRefresh(refresh: () => Promise<void>) {
  const { session } = useSession();
  const id = session?.user.id;
  const latest = useRef(refresh);
  latest.current = refresh;
  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      let timer: ReturnType<typeof setTimeout>;
      const run = () => {
        if (AppState.currentState === "active") void latest.current();
      };
      const stop = watchPlayerUpdates(id, () => {
        clearTimeout(timer);
        timer = setTimeout(run, 350);
      });
      const resume = AppState.addEventListener("change", (state) => {
        if (state === "active") run();
      });
      const fallback = setInterval(run, 60000);
      return () => {
        clearTimeout(timer);
        clearInterval(fallback);
        resume.remove();
        stop?.();
      };
    }, [id]),
  );
}
