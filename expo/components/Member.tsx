import { SegmentedControl } from "@/components/native";
import { useState } from "react";
import { View } from "react-native";
import { Text } from "./ui/Text";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { LoadError } from "./Screen";
import { useApi } from "@/lib/use-api";
import {
  type GetMyProfileOutput,
  type UpdateMyProfileInput,
  listMyBookings,
  listSessionPlayers,
  updateMyProfile,
} from "@/lib/api.gen";
import { activeByEvent } from "@/lib/ticket-state";

export function SessionPlayers({ id }: { id: string }) {
  const { data, loading, error, retry } = useApi(
    () => listSessionPlayers({ eventId: id }),
    "Daftar Pemain",
  );
  return (
    <View className="gap-stack rounded-card bg-card p-inset">
      <Text className="font-heading text-[17px]">Daftar Pemain</Text>
      {error ? (
        <LoadError message={error} onRetry={retry} />
      ) : loading ? (
        <Text>Memuat Pemain…</Text>
      ) : !data?.players.length ? (
        <Text className="text-[14px] text-muted-foreground">
          Nama Pemain terlihat setelah keikutsertaanmu terkonfirmasi.
        </Text>
      ) : (
        data.players.map((p, i) => (
          <View key={i} className="flex-row items-center gap-item py-stack">
            <Text className="rounded-full bg-secondary px-item py-stack font-heading">
              {p.initials}
            </Text>
            <Text className="flex-1">{"display_name" in p && typeof p.display_name === "string" ? p.display_name + (p.is_me ? " (Kamu)" : "") : p.is_me ? "Kamu" : "Pemain " + (i + 1)}</Text>
            <Text className="text-[14px] text-muted-foreground">{p.skill || "—"}</Text>
          </View>
        ))
      )}
    </View>
  );
}

const levels = ["Beginner", "Intermediate", "Advance"] as const;
export function MemberPanel({
  profile,
  refresh,
}: {
  profile: GetMyProfileOutput;
  refresh: () => Promise<void>;
}) {
  const tickets = useApi(listMyBookings, "Statistik Pemain");
  const [editing, edit] = useState(false);
  const [fullName, name] = useState("");
  const [whatsapp, phone] = useState("");
  const [level, choose] = useState<UpdateMyProfileInput["level"]>("Beginner");
  const [busy, lock] = useState(false);
  const [message, say] = useState("");
  const rows = tickets.data?.bookings ?? [];
  const stats = [
    ["Aktif", activeByEvent(rows, Date.now()).size],
    ["Terkonfirmasi", rows.filter((b) => b.status === "confirmed").length],
    ["Dibatalkan", rows.filter((b) => b.status === "cancelled").length],
  ];
  async function save() {
    const number = whatsapp.replace(/[\s-]/g, "");
    if (fullName.trim().length < 2 || !/^([+]?[0-9]{8,15})?$/.test(number))
      return say("Nama minimal 2 huruf. Nomor WhatsApp harus 8–15 digit atau kosong.");
    lock(true);
    say("");
    try {
      await updateMyProfile({ fullName: fullName.trim(), whatsapp: number, level });
      await refresh();
      edit(false);
      say("Profil tersimpan.");
    } catch {
      say("Profil belum tersimpan. Coba lagi.");
    } finally {
      lock(false);
    }
  }
  return (
    <View className="mt-item gap-item rounded-card bg-card p-inset">
      {editing ? (
        <View className="gap-stack">
          <Text className="font-heading">Nama Pemain</Text>
          <Input
            value={fullName}
            accessibilityLabel="Nama Pemain"
            onChangeText={name}
            maxLength={80}
          />
          <Text>WhatsApp (opsional)</Text>
          <Input
            value={whatsapp}
            accessibilityLabel="WhatsApp"
            keyboardType="phone-pad"
            onChangeText={phone}
          />
          <Text>Level bermain</Text>
          <View className="py-stack">
            <SegmentedControl
              options={levels.map((value) => ({ label: value, value }))}
              value={level}
              onChange={choose}
            />
          </View>
          <View className="flex-row gap-stack">
            <Button className="flex-1" disabled={busy} onPress={save}>
              {busy ? "Menyimpan…" : "Simpan profil"}
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onPress={() => {
                edit(false);
                say("");
              }}
            >
              Batal
            </Button>
          </View>
        </View>
      ) : (
        <Button
          variant="tinted"
          onPress={() => {
            name(profile.fullName);
            phone(profile.whatsapp);
            choose(levels.find((l) => l === profile.level) ?? "Beginner");
            say("");
            edit(true);
          }}
        >
          Edit profil
        </Button>
      )}
      {message ? <Text accessibilityLiveRegion="polite">{message}</Text> : null}
      <Text className="font-heading text-[17px]">Statistik Mabar</Text>
      {tickets.error ? (
        <LoadError message={tickets.error} onRetry={tickets.retry} />
      ) : tickets.data ? (
        <>
          <View className="flex-row flex-wrap gap-stack">
            {stats.map(([label, n]) => (
              <View
                key={label}
                className="min-w-[84px] flex-1 items-center rounded-control bg-secondary py-item"
              >
                <Text className="font-display text-[23px]">{n}</Text>
                <Text className="text-[12px]">{label}</Text>
              </View>
            ))}
          </View>
          <Text className="text-[12px] text-muted-foreground">
            Dari {rows.length} pendaftaran terbaru.
          </Text>
        </>
      ) : (
        <Text>Memuat statistik…</Text>
      )}
    </View>
  );
}
