import { SessionPlayers } from "@/components/Member";
import { activeByEvent } from "@/lib/ticket-state";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, View } from "react-native";

import { SegmentedControl } from "@/components/native";
import { LoadError, SkeletonRows } from "@/components/Screen";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import {
  ApiError,
  listMyBookings,
  createBooking,
  getAppLinks,
  getMyProfile,
  listEvents,
  type CreateBookingOutput,
} from "@/lib/api.gen";
import { formatRp, longDate, slotsLeft, statusLabel } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useSession } from "@/lib/newton-auth";
import { space } from "@/lib/theme";
import { useApi } from "@/lib/use-api";
import { subscribeScheduleUpdates } from "@/lib/schedule-sync";

const LEVELS = ["Beginner", "Intermediate", "Advance"] as const;
type Level = (typeof LEVELS)[number];

export default function DaftarScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, loading: sessionLoading } = useSession();
  const signedIn = Boolean(session);
  const mine = useApi(listMyBookings, "Tiket", signedIn);
  const existing = activeByEvent(mine.data?.bookings ?? [], Date.now()).get(id);
  const events = useApi(listEvents, "Jadwal mabar");
  const links = useApi(getAppLinks, "Tautan klub");
  const profile = useApi(getMyProfile, "Profil kamu", signedIn);
  const event = events.data?.events.find((e) => e.id === id);

  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [level, setLevel] = useState<Level>("Beginner");
  const [prefilled, setPrefilled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<CreateBookingOutput | null>(null);

  const submitting = useRef(false);
  const [validating, setValidating] = useState(false);
  const refreshRef = useRef(async () => {});
  useEffect(() => {
    refreshRef.current = async () => {
      await Promise.allSettled([
        Promise.resolve().then(() => events.refresh()),
        ...(signedIn ? [Promise.resolve().then(() => mine.refresh())] : []),
      ]);
    };
  }, [events.refresh, mine.refresh, signedIn]);

  useEffect(() => subscribeScheduleUpdates(() => refreshRef.current()), []);

  const registrationBlocked =
    busy || validating || sessionLoading || !signedIn ||
    !event || events.loading || events.refreshing || Boolean(events.error) ||
    mine.loading || mine.refreshing || Boolean(mine.error) || !mine.data || Boolean(existing);

  // Start from what the player told the club last time.
  useEffect(() => {
    if (prefilled || !profile.data) return;
    // Never replace what the player has already typed.
    const saved = profile.data;
    setName((typed) => typed || saved.fullName);
    setWhatsapp((typed) => typed || saved.whatsapp);
    if ((LEVELS as readonly string[]).includes(profile.data.level))
      setLevel(profile.data.level as Level);
    setPrefilled(true);
  }, [prefilled, profile.data]);

  async function submit() {
    if (registrationBlocked || submitting.current || !event) return;
    if (name.trim().length < 2) return setError("Tulis nama kamu, minimal 2 huruf.");
    if (!/^[0-9+ -]{8,20}$/.test(whatsapp.trim()))
      return setError("Nomor WhatsApp belum benar. Contoh: 0812 3456 7890.");
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      setValidating(true);
      const latest = await listEvents();
      if (!latest.events.some((item) => item.id === event.id)) {
        setError("Jadwal ini sudah tidak tersedia. Pilih jadwal lain.");
        await refreshRef.current();
        return;
      }
      const result = await createBooking({
        eventId: event.id,
        playerName: name.trim(),
        whatsapp: whatsapp.trim(),
        level,
      });
      success();
      setTicket(result);
      await refreshRef.current();
    } catch (e) {
      void refreshRef.current();
      setError(
        e instanceof ApiError && e.status === 409
          ? "Pendaftaran tidak dapat dilanjutkan. Jadwal atau booking mungkin sudah berubah."
          : "Pendaftaran belum terkirim. Periksa koneksi lalu coba lagi.",
      );
    } finally {
      setValidating(false);
      submitting.current = false;
      setBusy(false);
    }
  }

  if (ticket && (!event || events.error || events.refreshing || events.loading || mine.refreshing || mine.error || !existing)) {
    return (
      <ScrollView className="flex-1 bg-background"
        contentContainerStyle={[readable, { padding: space.margin, gap: space.item }]}>
        <Text accessibilityRole="header" className="font-display text-[24px]">
          Pendaftaran tercatat
        </Text>
        <Text selectable>{ticket.code}</Text>
        <Text className="text-muted-foreground">
          Periksa status terbaru tiket sebelum melakukan pembayaran.
        </Text>
        <Button onPress={() => router.dismissTo("/tiket")}>Lihat tiket saya</Button>
      </ScrollView>
    );
  }

  if (ticket && event) {
    const waiting = existing?.status === "waiting_list";
    const canPay = existing?.status === "pending_verification" || existing?.status === "awaiting_payment";
    return (
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { padding: space.margin, gap: space.item }]}
      >
        <View className="rounded-hero bg-[#0F2544] p-margin dark:bg-[#10233F]">
          <Text className="text-[13px] font-semibold text-[#7FD6DE]">NEWTON BC</Text>
          <Text
            accessibilityRole="header"
            className="mt-inline font-display text-[28px] leading-[34px] text-white"
          >
            {waiting ? "Kamu masuk waiting list" : "Kamu terdaftar"}
          </Text>
          <Text className="mt-stack text-[17px] leading-[22px] text-white">{event.title}</Text>
          <Text className="text-[15px] leading-[21px] text-[#B6C6DA]">
            {longDate(event.startsAt)}, {event.timeSlots}
          </Text>
          <Text className="mt-margin font-display text-[22px] tracking-[2px] text-white" selectable>
            {ticket.code}
          </Text>
          <Text className="mt-inline text-[13px] text-[#B6C6DA]">
            {waiting && ticket.waitlistPosition
              ? `Antrean no. ${ticket.waitlistPosition}`
              : statusLabel(existing?.status ?? ticket.status)}
          </Text>
        </View>
        {canPay ? (
          <Text className="pt-stack text-[15px] leading-[21px] text-muted-foreground">
            Bayar {formatRp(ticket.amount)} lewat transfer. Nomor rekening dikirim Admin lewat
            WhatsApp.
          </Text>
        ) : waiting ? (
          <Text className="pt-stack text-[15px] leading-[21px] text-muted-foreground">
            Kamu dikabari begitu ada slot kosong. Belum ada yang perlu dibayar.
          </Text>
        ) : null}
        {canPay && links.data ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => void Linking.openURL(links.data!.adminWhatsappUrl)}
            className="min-h-[52px] items-center justify-center rounded-control bg-[#F27405] px-margin active:opacity-85"
          >
            <Text className="font-heading text-[17px] text-[#0F2544]">Minta rekening ke Admin</Text>
          </Pressable>
        ) : null}
        <Button variant="tinted" onPress={() => router.dismissTo("/tiket")}>
          Lihat tiket saya
        </Button>
      </ScrollView>
    );
  }

  const full = event ? slotsLeft(event.filled, event.quotaMax).isFull : false;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingVertical: space.margin, gap: space.item }]}
      >
        {events.loading ? <SkeletonRows count={3} /> : null}
        {events.error && !event ? (
          <LoadError message={events.error} onRetry={events.retry} />
        ) : null}
        {!events.loading && !events.error && !event ? (
          <Text className="px-margin text-[15px] leading-[21px] text-muted-foreground">
            Jadwal ini sudah tidak tersedia. Pilih jadwal lain.
          </Text>
        ) : null}

        {event ? (
          <View className="gap-item px-margin">
            <View>
              <Text
                accessibilityRole="header"
                className="font-display text-[28px] leading-[34px] text-foreground"
              >
                {event.title}
              </Text>
              <Text className="mt-inline text-[17px] leading-[22px] text-foreground">
                {longDate(event.startsAt)}, {event.timeSlots}
              </Text>
              <Text className="text-[15px] leading-[21px] text-muted-foreground">
                {event.venue}, {event.address}
              </Text>
              <Text className="mt-stack font-heading text-[17px] text-foreground">
                {formatRp(event.price)}
              </Text>
            </View>

            <View className="gap-stack rounded-card bg-[#0F2544] p-inset">
              <Text className="font-heading text-white">{event.eventType}</Text>
              <Text className="text-[#91EBE7]">
                {event.filled} dari {event.quotaMax} slot terisi · {event.waitlist} antre
              </Text>
              {event.mapsUrl.startsWith("https://") ? (
                <Button
                  className="mt-stack border border-[#91EBE7]"
                  onPress={() => void Linking.openURL(event.mapsUrl)}
                >
                  Buka peta
                </Button>
              ) : null}
            </View>
            {signedIn ? <SessionPlayers key={id} id={id} /> : null}
            {sessionLoading ? <View className="h-[64px] rounded-control bg-muted" /> : null}

            {!sessionLoading && !signedIn ? (
              <View className="items-start gap-item pt-inset">
                <Text className="text-[15px] leading-[21px] text-muted-foreground">
                  Masuk dulu supaya tiket tersimpan di akun kamu.
                </Text>
                <Button onPress={() => router.push("/masuk")}>Masuk untuk daftar</Button>
              </View>
            ) : null}

            {signedIn && mine.error ? (
              <LoadError message={mine.error} onRetry={mine.retry} />
            ) : signedIn && existing ? (
              <Button
                onPress={() =>
                  router.navigate({ pathname: "/tiket", params: { eventId: id, filter: "active" } })
                }
              >
                Lihat tiket
              </Button>
            ) : signedIn && mine.data ? (
              <View className="gap-item pt-inset">
                <Input
                  accessibilityLabel="Nama Pemain"
                  placeholder="Nama Pemain"
                  value={name}
                  onChangeText={setName}
                  textContentType="name"
                  autoComplete="name"
                />
                <Input
                  accessibilityLabel="Nomor WhatsApp"
                  placeholder="Nomor WhatsApp"
                  value={whatsapp}
                  onChangeText={setWhatsapp}
                  keyboardType="phone-pad"
                  textContentType="telephoneNumber"
                  autoComplete="tel"
                />
                <SegmentedControl
                  options={LEVELS.map((value) => ({ label: value, value }))}
                  value={level}
                  onChange={setLevel}
                />
                <Text className="text-[13px] leading-[18px] text-muted-foreground">
                  {full
                    ? "Sesi ini penuh. Kamu masuk waiting list dan dikabari kalau ada slot."
                    : "Pembayaran lewat transfer; Admin mengirim nomor rekening lewat WhatsApp."}
                </Text>
                {error ? (
                  <Text className="text-[15px] leading-[21px] text-destructive">{error}</Text>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  disabled={registrationBlocked}
                  accessibilityState={{ disabled: registrationBlocked, busy }}
                  style={{ opacity: registrationBlocked ? 0.55 : 1 }}
                  onPress={() => void submit()}
                  className="min-h-[52px] items-center justify-center rounded-control bg-[#F27405] px-margin active:opacity-85"
                >
                  <Text className="font-heading text-[17px] text-[#0F2544]">
                    {validating ? "Memeriksa jadwal…" : busy ? "Mengirim…" : events.refreshing || mine.refreshing ? "Memperbarui…" : full ? "Masuk waiting list" : "Daftar mabar"}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}