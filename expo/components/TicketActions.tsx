import { useState } from "react";
import { View } from "react-native";
import { toQR } from "toqr";
import Svg, { Path } from "react-native-svg";
import { Button } from "./ui/Button";
import { Text } from "./ui/Text";
import { createProofUpload, submitTransferProof } from "@/lib/api.gen";
import { mobileConfig } from "@/lib/newton-config.runtime";
import { pickProof } from "@/lib/pick-proof";
import { proofType, uploadDestination } from "@/lib/proof-format";

export function TicketQR({ code }: { code: string }) {
  const matrix = toQR(code);
  const n = Math.sqrt(matrix.length);
  let path = "";
  matrix.forEach((v, i) => {
    if (v) path += "M" + (i % n) + " " + Math.floor(i / n) + "h1v1h-1z";
  });
  return (
    <View className="items-center gap-stack rounded-card bg-white p-item">
      <Svg
        width={174}
        height={174}
        viewBox={`-4 -4 ${n + 8} ${n + 8}`}
        accessibilityLabel={"QR tiket " + code}
      >
        <Path fill="#071D36" d={path} />
      </Svg>
      <Text className="text-center font-heading text-[#0F2544]">{code}</Text>
      <Text className="text-center text-[13px] text-[#0F2544]">
        Tunjukkan ke Admin untuk mencocokkan tiket.
      </Text>
    </View>
  );
}
export function ProofUpload({ id, refresh }: { id: string; refresh: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [message, say] = useState("");
  const [done, finish] = useState(false);
  async function upload() {
    if (busy || !mobileConfig.ok) return;
    setBusy(true);
    say("");
    try {
      const file = await pickProof();
      if (!file) return;
      if (file.size > 5242880 || !file.size)
        return say("Pilih JPG atau PNG berukuran maksimal 5 MB.");
      const body = await file.arrayBuffer();
      const contentType = proofType(new Uint8Array(body));
      const { path, uploadUrl } = await createProofUpload({ id, contentType });
      const response = await fetch(uploadDestination(uploadUrl, mobileConfig.supabaseUrl, path), {
        method: "PUT",
        headers: { "Content-Type": contentType, apikey: mobileConfig.publishableKey },
        body,
      });
      if (!response.ok) throw Error();
      const result = await submitTransferProof({ id, path });
      if (!result.uploaded) throw Error();
      finish(true);
      say("Bukti terkirim. Menunggu verifikasi Admin.");
      await refresh();
    } catch (e) {
      say(
        e instanceof Error && e.message === "Pilih foto JPG atau PNG."
          ? e.message
          : "Bukti belum terkirim. Periksa koneksi dan coba lagi.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <View className="gap-stack">
      {!done ? (
        <>
          <Text className="text-[13px] text-muted-foreground">
            Pilih bukti pembayaran JPG atau PNG (maks. 5 MB). Tutupi PAN/rekening pribadi. Sisakan merchant, nominal, waktu, bank, dan referensi transaksi.
          </Text>
          <Button disabled={busy} onPress={upload}>
            {busy ? "Mengunggah…" : "Unggah bukti pembayaran"}
          </Button>
        </>
      ) : null}
      {message ? <Text accessibilityLiveRegion="polite">{message}</Text> : null}
    </View>
  );
}
