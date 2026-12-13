// Business rules for the Club Store admin menu.
// Kept separate from the panel so the rules can be tested on their own.

export const ORDER_STATUSES = ["menunggu_pembayaran", "diproses", "selesai", "dibatalkan"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  menunggu_pembayaran: "Menunggu pembayaran",
  diproses: "Diproses",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};

// "selesai" and "dibatalkan" close the order: it can never move again.
const FINAL_ORDER_STATUSES: readonly OrderStatus[] = ["selesai", "dibatalkan"];

export function isFinalOrderStatus(status: OrderStatus): boolean {
  return FINAL_ORDER_STATUSES.includes(status);
}

export function canChangeOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return false;
  if (isFinalOrderStatus(from)) return false;
  return ORDER_STATUSES.includes(to);
}

/** Lowercase, ASCII, hyphen-separated — the shape the /store page links to. */
export function normalizeSlug(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Comma-separated input from the admin form -> the text[] the database stores. */
export function parseSizes(value: string): string[] {
  return Array.from(new Set(value.split(",").map((size) => size.trim()).filter(Boolean)));
}

export type ProductDraft = {
  name: string;
  slug: string;
  category: string;
  description: string;
  price: string;
  stock: string;
  badge: string;
  sizes: string;
  sort_order: string;
};

export const emptyProductDraft: ProductDraft = {
  name: "",
  slug: "",
  category: "Apparel",
  description: "",
  price: "",
  stock: "0",
  badge: "",
  sizes: "",
  sort_order: "0",
};

export type ProductDraftErrors = Partial<Record<keyof ProductDraft, string>>;

export function validateProductDraft(draft: ProductDraft): ProductDraftErrors {
  const errors: ProductDraftErrors = {};

  if (!draft.name.trim()) errors.name = "Nama produk wajib diisi.";
  if (!normalizeSlug(draft.slug)) errors.slug = "Slug wajib diisi.";
  if (!draft.category.trim()) errors.category = "Kategori wajib diisi.";

  const price = Number(draft.price);
  if (draft.price.trim() === "" || !Number.isFinite(price) || price < 0) {
    errors.price = "Harga harus angka dan tidak boleh negatif.";
  }

  const stock = Number(draft.stock);
  if (draft.stock.trim() === "" || !Number.isInteger(stock) || stock < 0) {
    errors.stock = "Stok harus angka bulat dan tidak boleh negatif.";
  }

  if (draft.sort_order !== "") {
    const order = Number(draft.sort_order);
    if (!Number.isInteger(order) || order < 0) errors.sort_order = "Urutan harus angka bulat dan tidak boleh negatif.";
  }

  return errors;
}
