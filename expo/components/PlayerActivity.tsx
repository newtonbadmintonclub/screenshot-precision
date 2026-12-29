
import { useFocusEffect } from "expo-router";
import {
  useCallback,
  useRef,
  useState,
} from "react";

import {
  AppState,
  Image,
  Pressable,
  View,
} from "react-native";

import {
  watchPlayerUpdates,
  useSession,
} from "@/lib/newton-auth";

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

import { PushControl } from "./PushControl";
import { Text } from "./ui/Text";
import { LoadError } from "./Screen";

// ======================================================
// DATE AND TIME FORMATTER
// ======================================================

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

// ======================================================
// PLAYER PHOTO
// ======================================================

export function PlayerPhoto({
  id,
  name,
}: {
  id: string;
  name: string;
}) {
  const photo = useApi(
    getPlayerPhoto,
    "Foto Pemain"
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const busyRef = useRef(false);

  async function choose() {
    if (
      busyRef.current ||
      !mobileConfig.ok
    ) {
      return;
    }

    busyRef.current = true;

    setBusy(true);
    setError("");

    try {
      const file = await pickProof();

      if (!file) return;

      if (
        !file.size ||
        file.size > 2097152
      ) {
        setError("Maks. 2 MB");
        return;
      }

      const body = await file.arrayBuffer();

      const contentType = proofType(
        new Uint8Array(body)
      );

      const { uploadUrl } =
        await createPlayerPhotoUpload({
          contentType,
        });

      const url = new URL(uploadUrl);

      // Validate signed upload destination.

      if (
        url.origin !==
          new URL(
            mobileConfig.supabaseUrl
          ).origin ||
        url.pathname !==
          "/storage/v1/object/upload/sign/player-photos/" +
            id +
            "/avatar" ||
        !url.searchParams.get("token")
      ) {
        throw new Error(
          "URL upload tidak valid"
        );
      }

      const response = await fetch(
        url.href,
        {
          method: "PUT",
          body,
          headers: {
            "Content-Type": contentType,
            apikey:
              mobileConfig.publishableKey,
          },
        }
      );

      if (!response.ok) {
        throw new Error(
          "Upload foto gagal"
        );
      }

      await photo.retry();

    } catch {
      setError("Gagal. Coba lagi");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Ubah foto Pemain, JPG atau PNG maksimal 2 MB"
      accessibilityState={{
        disabled: busy,
        busy,
      }}
      className="items-center gap-stack"
      disabled={busy}
      onPress={() => void choose()}
    >
      {photo.data?.url ? (
        <Image
          source={{
            uri: photo.data.url,
          }}
          style={{
            width: 54,
            height: 54,
            borderRadius: 27,
          }}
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

      <Text className="text-[12px] text-white">
        {busy
          ? "Mengunggah…"
          : error || "Ubah foto"}
      </Text>

      {photo.error && (
        <Text
          onPress={photo.retry}
          className="text-white"
        >
          Coba lagi
        </Text>
      )}

    </Pressable>
  );
}

// ======================================================
// MATCH STATUS LABELS
// ======================================================

const labels: Record<string, string> = {
  planned: "Terjadwal",
  in_progress: "Sedang bermain",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

// ======================================================
// PLAYER ACTIVITY
// ======================================================

export function PlayerActivity() {
  const { session, loading } =
    useSession();

  if (loading || !session) {
    return null;
  }

  return (
    <PlayerActivityContent
      key={session.user.id}
    />
  );
}

function PlayerActivityContent() {
  const {
    data,
    error,
    retry,
    loading,
    refreshing,
    refresh,
  } = useApi(
    getPlayerActivity,
    "Aktivitas Pemain"
  );

  useLiveRefresh(refresh);

  const [expanded, setExpanded] =
    useState(false);

  return (
    <View className="mt-item gap-stack rounded-card bg-card p-inset">

      <Text className="font-heading text-[17px]">
        Kehadiran dan pertandingan
      </Text>

      {error ? (
        <LoadError
          message={error}
          onRetry={retry}
        />
      ) : loading || !data ? (
        <Text>
          Memuat aktivitas…
        </Text>
      ) : (
        <>

          {/* MATCH STATISTICS */}

          <Text className="font-heading">
            Hasil pertandingan
          </Text>

          <View className="flex-row gap-stack">

            <View className="flex-1 items-center rounded-control bg-secondary p-item">

              <Text className="font-display text-[23px]">
                {data.wins + data.losses}
              </Text>

              <Text className="text-[12px] text-muted-foreground">
                Partai
              </Text>

            </View>

            <View className="flex-1 items-center rounded-control bg-secondary p-item">

              <Text className="font-display text-[23px] text-[#0E9AA7]">
                {data.wins}
              </Text>

              <Text className="text-[12px] text-muted-foreground">
                Menang
              </Text>

            </View>

            <View className="flex-1 items-center rounded-control bg-secondary p-item">

              <Text className="font-display text-[23px] text-destructive">
                {data.losses}
              </Text>

              <Text className="text-[12px] text-muted-foreground">
                Kalah
              </Text>

            </View>

          </View>

          <Text>
            Persentase menang ·{" "}
            {data.wins + data.losses
              ? Math.round(
                  (data.wins * 100) /
                    (data.wins + data.losses)
                ) + "%"
              : "Belum ada skor"}
          </Text>

          {/* MATCH HISTORY */}

          {data.results
            .slice(0, expanded ? 10 : 1)
            .map((r) => (
              <View
                key={r.id}
                className="gap-stack rounded-control bg-secondary p-item"
              >

                <Text className="font-heading">
                  {r.won
                    ? "Menang"
                    : "Kalah"}{" "}
                  · {r.own}–{r.other}
                </Text>

                <Text>
                  {r.title} · Partai {r.number}
                </Text>

                <Text className="text-muted-foreground">
                  {time(r.start)}
                </Text>

              </View>
            ))}

          {/* PLAYER ATTENDANCE */}

          <Text className="font-display text-[23px]">
            {data.total} sesi dihadiri
          </Text>

          {data.visits
            .slice(0, expanded ? 10 : 1)
            .map((v) => (
              <View key={v.id}>

                <Text>
                  {v.title}
                </Text>

                <Text className="text-muted-foreground">
                  Hadir · {time(v.at)}
                </Text>

              </View>
            ))}

          {(data.visits.length > 1 ||
            data.results.length > 1) && (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                expanded,
              }}
              onPress={() =>
                setExpanded(
                  (previous) => !previous
                )
              }
            >
              <Text className="text-primary">
                {expanded
                  ? "Ringkas"
                  : "Lihat riwayat terbaru"}
              </Text>
            </Pressable>
          )}

          {/* PLAYER MATCH SCHEDULE */}

          <Text className="font-heading">
            Jadwal saya
          </Text>

          {!data.games.length && (
            <Text className="text-muted-foreground">
              Belum ada pertandingan mulai hari ini.
            </Text>
          )}

          {data.games.map((g) => {
            const names = (
              partner: boolean
            ) =>
              g.players
                ?.filter(
                  (p) =>
                    p.partner === partner
                )
                .map(
                  (p) => p.initials
                )
                .join(" & ") || "—";

            return (
              <View
                className="gap-stack rounded-control bg-secondary p-item"
                key={g.id}
              >

                <Text className="font-heading">
                  {g.title} ·{" "}
                  {labels[g.status] ??
                    "Belum diketahui"}
                </Text>

                <Text>
                  Partai {g.number} · {g.court}
                </Text>

                <Text>
                  {g.scheduled
                    ? "Bermain"
                    : "Sesi mulai"}{" "}
                  ·{" "}
                  {time(
                    g.scheduled ?? g.start
                  )}
                </Text>

                <Text>
                  Pasangan {names(true)}
                  {" · "}
                  Lawan {names(false)}
                </Text>

              </View>
            );
          })}

          {/* MANUAL REFRESH */}

          <Pressable
            accessibilityRole="button"
            disabled={refreshing}
            onPress={() =>
              void refresh()
            }
          >
            <Text className="text-primary">
              {refreshing
                ? "Memperbarui jadwal…"
                : "Perbarui jadwal"}
            </Text>
          </Pressable>

        </>
      )}

    </View>
  );
}

// ======================================================
// PLAYER NOTIFICATION CENTER
// ======================================================

type PlayerInboxProps = {
  standalone?: boolean;
};

export function PlayerInbox({
  standalone = false,
}: PlayerInboxProps = {}) {
  const { session, loading } =
    useSession();

  if (loading) {
    return (
      <Text>
        Memuat akun…
      </Text>
    );
  }

  if (!session) {
    return (
      <Text className="text-muted-foreground">
        Masuk untuk melihat notifikasi kamu.
      </Text>
    );
  }

  return (
    <PlayerInboxContent
      key={session.user.id}
      standalone={standalone}
    />
  );
}

// ======================================================
// NOTIFICATION CONTENT
// ======================================================

function PlayerInboxContent({
  standalone,
}: {
  standalone: boolean;
}) {
  const {
    data,
    error,
    retry,
    refresh,
    loading,
    refreshing,
  } = useApi(
    getPlayerInbox,
    "Notifikasi"
  );

  useLiveRefresh(refresh);

  const [open, setOpen] =
    useState(standalone);

  const [filter, setFilter] =
    useState<"all" | "unread">("all");

  const [failed, setFailed] =
    useState(false);

  const [busy, setBusy] =
    useState(false);

  const busyRef = useRef(false);

  const items = data?.items ?? [];

  const unread = items.filter(
    (item) => !item.is_read
  );

  const visible =
    filter === "unread"
      ? unread
      : items;

  const expanded =
    standalone || open;

  // --------------------------------------------------
  // MARK ONE MESSAGE AS READ
  // --------------------------------------------------

  async function read(id: string) {
    if (busyRef.current || error) {
      return;
    }

    busyRef.current = true;

    setBusy(true);
    setFailed(false);

    try {
      await markPlayerMessageRead({
        id,
      });

      await refresh();

    } catch {
      setFailed(true);

    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  // --------------------------------------------------
  // MARK ALL LOADED MESSAGES AS READ
  // --------------------------------------------------

  async function readAll() {
    if (
      busyRef.current ||
      error ||
      !unread.length
    ) {
      return;
    }

    busyRef.current = true;

    setBusy(true);
    setFailed(false);

    try {
      for (const item of unread) {
        await markPlayerMessageRead({
          id: item.id,
        });
      }

    } catch {
      setFailed(true);

    } finally {
      try {
        await refresh();
      } catch {
        setFailed(true);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    }
  }

  // ====================================================
  // NOTIFICATION INTERFACE
  // ====================================================

  return (
    <View className="mt-item gap-item rounded-card bg-card p-inset">

      {/* NOTIFICATION HEADER */}

      <View className="flex-row items-center justify-between gap-item">

        <View className="flex-1">

          <Text className="font-heading text-[17px]">
            Notifikasi
          </Text>

          <Text className="text-[13px] text-muted-foreground">
            {error
              ? "Status terbaru belum tersedia"
              : data
                ? `${unread.length} belum dibaca`
                : "Informasi terbaru Newton BC"}
          </Text>

        </View>

        {!error && unread.length > 0 && (
          <View className="min-w-[30px] items-center justify-center rounded-full bg-[#0E9AA7] px-item py-stack">

            <Text className="font-semibold text-white">
              {unread.length > 99
                ? "99+"
                : unread.length}
            </Text>

          </View>
        )}

      </View>

      {/* EXPAND AND COLLAPSE */}

      {!standalone && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{
            expanded: open,
          }}
          onPress={() =>
            setOpen(
              (previous) => !previous
            )
          }
        >
          <Text className="text-primary">
            {open
              ? "Tutup notifikasi"
              : "Lihat pesan terbaru"}
          </Text>
        </Pressable>
      )}

      {/* API ERROR */}

      {error && (
        <LoadError
          message={error}
          onRetry={retry}
        />
      )}

      {expanded && (
        <>

          {/* PUSH NOTIFICATION SETTINGS */}

          <PushControl />

          {/* NOTIFICATION FILTER */}

          <View className="flex-row gap-stack">

            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                selected:
                  filter === "all",
              }}
              onPress={() =>
                setFilter("all")
              }
              className={
                filter === "all"
                  ? "flex-1 items-center rounded-full bg-[#0F2544] py-item"
                  : "flex-1 items-center rounded-full bg-secondary py-item"
              }
            >

              <Text
                className={
                  filter === "all"
                    ? "text-[13px] font-semibold text-white"
                    : "text-[13px] font-semibold text-foreground"
                }
              >
                Semua ({items.length})
              </Text>

            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                selected:
                  filter === "unread",
              }}
              onPress={() =>
                setFilter("unread")
              }
              className={
                filter === "unread"
                  ? "flex-1 items-center rounded-full bg-[#0F2544] py-item"
                  : "flex-1 items-center rounded-full bg-secondary py-item"
              }
            >

              <Text
                className={
                  filter === "unread"
                    ? "text-[13px] font-semibold text-white"
                    : "text-[13px] font-semibold text-foreground"
                }
              >
                Belum dibaca ({unread.length})
              </Text>

            </Pressable>

          </View>

          {/* MARK ALL READ */}

          {!error &&
            unread.length > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  disabled:
                    busy || refreshing,
                  busy,
                }}
                disabled={
                  busy || refreshing
                }
                onPress={() =>
                  void readAll()
                }
              >
                <Text className="text-[13px] font-semibold text-primary">
                  {busy
                    ? "Menyimpan…"
                    : "Tandai semua sudah dibaca"}
                </Text>
              </Pressable>
            )}

          {/* MANUAL REFRESH */}

          <Pressable
            accessibilityRole="button"
            disabled={
              refreshing || busy
            }
            onPress={() =>
              void refresh()
            }
          >
            <Text className="text-[13px] text-primary">
              {refreshing
                ? "Memperbarui notifikasi…"
                : "Perbarui notifikasi"}
            </Text>
          </Pressable>

          {/* LOADING */}

          {!error &&
            (loading || !data) && (
              <Text className="text-muted-foreground">
                Memuat notifikasi…
              </Text>
            )}

          {/* EMPTY STATE */}

          {!loading &&
            !error &&
            data &&
            !visible.length && (
              <View className="items-center gap-stack rounded-control bg-secondary p-inset">

                <Text className="font-heading">
                  {filter === "unread"
                    ? "Tidak ada pesan belum dibaca"
                    : "Belum ada notifikasi"}
                </Text>

                <Text className="text-center text-[13px] text-muted-foreground">
                  Informasi terbaru dari Newton BC akan muncul di sini.
                </Text>

              </View>
            )}

          {/* NOTIFICATION LIST */}

          {!error &&
            visible.map((item) => (
              <View
                key={item.id}
                className={
                  item.is_read
                    ? "gap-stack rounded-control border border-border bg-card p-item"
                    : "gap-stack rounded-control border border-[#0E9AA7] bg-secondary p-item"
                }
              >

                <View className="flex-row items-center gap-stack">

                  {!item.is_read && (
                    <View className="size-[8px] rounded-full bg-[#0E9AA7]" />
                  )}

                  <Text className="flex-1 font-heading text-[15px]">
                    {item.title}
                  </Text>

                </View>

                <Text className="text-[14px] leading-[21px] text-foreground">
                  {item.message}
                </Text>

                <Text className="text-[12px] text-muted-foreground">
                  {time(item.created_at)}
                </Text>

                {!item.is_read && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{
                      disabled: busy,
                    }}
                    disabled={busy}
                    onPress={() =>
                      void read(item.id)
                    }
                  >
                    <Text className="text-[13px] font-semibold text-primary">
                      Tandai sudah dibaca
                    </Text>
                  </Pressable>
                )}

              </View>
            ))}

        </>
      )}

      {/* SAVE ERROR */}

      {failed && (
        <Text className="text-[13px] text-destructive">
          Sebagian status baca mungkin belum tersimpan. Perbarui dan coba lagi.
        </Text>
      )}

    </View>
  );
}

// ======================================================
// REALTIME PLAYER UPDATE HOOK
// ======================================================

function useLiveRefresh(
  refresh: () => Promise<void>
) {
  const { session } =
    useSession();

  const id = session?.user.id;

  const latest = useRef(refresh);

  latest.current = refresh;

  useFocusEffect(
    useCallback(() => {
      if (!id) return;

      let disposed = false;
      let refreshing = false;
      let refreshAgain = false;

      let timer:
        | ReturnType<typeof setTimeout>
        | undefined;

      const run = async () => {
        if (
          disposed ||
          AppState.currentState !== "active"
        ) {
          return;
        }

        if (refreshing) {
          refreshAgain = true;
          return;
        }

        refreshing = true;

        try {
          await latest.current();

        } catch (error) {
          console.warn(
            "[Newton Player Realtime] Refresh gagal:",
            error
          );

        } finally {
          refreshing = false;

          if (
            refreshAgain &&
            !disposed
          ) {
            refreshAgain = false;
            schedule();
          }
        }
      };

      const schedule = () => {
        if (disposed) return;

        clearTimeout(timer);

        timer = setTimeout(() => {
          void run();
        }, 350);
      };

      // User-specific notification listener.

      const stop = watchPlayerUpdates(
        id,
        schedule
      );

      // Refresh when the app returns to foreground.

      const resume =
        AppState.addEventListener(
          "change",
          (state) => {
            if (state === "active") {
              schedule();
            }
          }
        );

      // Polling fallback when realtime is unavailable.

      const fallback = setInterval(
        schedule,
        30000
      );

      return () => {
        disposed = true;

        clearTimeout(timer);
        clearInterval(fallback);

        resume.remove();

        stop?.();
      };

    }, [id])
  );
}
