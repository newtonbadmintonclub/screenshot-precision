// The app's places, defined once for the phone tab bar and Quick view's.
export const accent = "#0E9AA7";
export const accentTint = "#D5F0F2";

export const tabs = [
  { name: "index", title: "Jadwal", sf: { default: "calendar", selected: "calendar" }, md: "calendar_today" },
  { name: "tiket", title: "Tiket", sf: { default: "ticket", selected: "ticket.fill" }, md: "confirmation_number" },
  { name: "store", title: "Store", sf: { default: "bag", selected: "bag.fill" }, md: "shopping_bag" },
  { name: "akun", title: "Akun", sf: { default: "person", selected: "person.fill" }, md: "person" },
] as const;
