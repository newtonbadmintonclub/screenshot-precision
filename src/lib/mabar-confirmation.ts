import { formatEventDate, formatRp } from "./brand";

export function confirmationWhatsApp(input: {
  playerName: string;
  whatsapp: string;
  code: string;
  amount: number;
  event: { title: string; starts_at: string; venue: string; time_slots: string; maps_url?: string | null };
}) {
  let number = input.whatsapp.replace(/[\s()+-]/g, "");
  if (number.startsWith("0")) number = "62" + number.slice(1);
  // Avoid silently sending to an invalid or unrelated number.
  if (!/^\d{8,15}$/.test(number)) return null;
  const message = [
    `Halo ${input.playerName}! 🏸`,
    "",
    "Pembayaran kamu telah berhasil diverifikasi oleh Newton Badminton Club.",
    "*Kamu berhasil join Mabar!*",
    "",
    `• Sesi: ${input.event.title}`,
    `• Tanggal: ${formatEventDate(input.event.starts_at)}`,
    `• Jam: ${input.event.time_slots} WIB`,
    `• Lokasi: ${input.event.venue}`,
    ...(input.event.maps_url && /^https:\/\//.test(input.event.maps_url) ? [`• Maps: ${input.event.maps_url}`] : []),
    `• Pembayaran: ${formatRp(input.amount)} (terverifikasi)`,
    `• Kode pendaftaran: ${input.code}`,
    "",
    "Nama kamu sudah masuk daftar Pemain terkonfirmasi. Cukup sebutkan nama saat hadir; tidak perlu tiket.",
    "Sampai jumpa di lapangan!",
    "",
    "Newton Badminton Club Malang",
  ].join("\n");
  return { message, url: `https://wa.me/${number}?text=${encodeURIComponent(message)}` };
}
