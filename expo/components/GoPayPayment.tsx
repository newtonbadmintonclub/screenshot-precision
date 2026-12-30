import { useMemo } from "react";
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { toQR } from "toqr";
import { Button } from "./ui/Button";
import { Text } from "./ui/Text";
import { formatRp } from "@/lib/format";
import { mobileConfig, isGoPaySimulation } from "@/lib/newton-config.runtime";
import type { MobileBooking, QrisMode } from "@/lib/mobile-bookings";

function PaymentQR({ payload }: { payload: string }) {
  const { n, path } = useMemo(() => {
    const matrix = toQR(payload);
    const n = Math.sqrt(matrix.length);
    let path = "";
    matrix.forEach((v, i) => {
      if (v) path += "M" + (i % n) + " " + Math.floor(i / n) + "h1v1h-1z";
    });
    return { n, path };
  }, [payload]);
  return <View className="items-center rounded-card bg-white p-item">
    <Svg width={250} height={250} viewBox={`-4 -4 ${n + 8} ${n + 8}`} accessibilityLabel="QRIS pembayaran Newton Badminton Club">
      <Path fill="#000000" d={path} />
    </Svg>
    <Text className="font-heading text-[#0F2544]">Newton Badminton Club</Text>
    <Text className="text-[12px] text-[#0F2544]">NMID ID1026677556932</Text>
  </View>;
}

export function GoPayPayment({ booking, mode, now, fresh, refresh }: {
  booking: MobileBooking; mode: QrisMode | undefined; now: number; fresh: boolean; refresh: () => Promise<void>;
}) {
  const remaining = Math.max(0, Math.ceil((Date.parse(booking.paymentExpiresAt ?? "") - now) / 1000));
  const simulation = isGoPaySimulation && mode === "simulation";
  const live = mobileConfig.ok && mobileConfig.environment === "production" && mode === "live";
  // No live QR asset in the APK. Only a currently valid server response may display it.
  const payload = booking.qrPayload;
  const showQr = fresh && live && booking.paymentProvider === "gopay_manual" && remaining > 0 &&
    typeof payload === "string" && payload.startsWith("000201010211") && payload.includes("ID1026677556932") && payload.length < 400;
  return <View className="gap-stack rounded-card bg-secondary p-item mb-item">
    <Text className="font-heading">QRIS GoPay Merchant{simulation ? " · Simulasi" : ""}</Text>
    <Text className="font-heading text-[22px]">{formatRp(booking.amount)}</Text>
    {remaining > 0 && <Text>Sisa waktu {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2,"0")}</Text>}
    {showQr && payload ? <>
      <PaymentQR payload={payload} />
      <Text>Scan atau simpan tangkapan layar QRIS, bayar nominal yang tepat, dan pastikan nama merchant benar. Bayar hanya sekali; unggah bukti sebelum waktu habis.</Text>
    </> : simulation ? <Text>Simulasi tanpa uang nyata. Unggah bukti fiktif saja. Jangan melakukan pembayaran.</Text> :
      <Text>QRIS belum tersedia atau tidak dapat diperbarui. Jangan membayar dari QR lama. Jika sudah membayar, unggah bukti atau hubungi Admin.</Text>}
    <Button variant="tinted" onPress={() => void refresh()}>Perbarui status pembayaran</Button>
  </View>;
}
