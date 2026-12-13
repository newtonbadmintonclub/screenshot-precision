import { describe, expect, it } from "vitest";
import {
  canChangeOrderStatus,
  emptyProductDraft,
  isFinalOrderStatus,
  normalizeSlug,
  parseSizes,
  validateProductDraft,
} from "@/lib/store-rules";

describe("Club Store order status rules", () => {
  it("lets an unpaid order move to processed, finished, or cancelled", () => {
    expect(canChangeOrderStatus("menunggu_pembayaran", "diproses")).toBe(true);
    expect(canChangeOrderStatus("menunggu_pembayaran", "selesai")).toBe(true);
    expect(canChangeOrderStatus("menunggu_pembayaran", "dibatalkan")).toBe(true);
  });

  it("keeps a finished or cancelled order closed", () => {
    expect(isFinalOrderStatus("selesai")).toBe(true);
    expect(isFinalOrderStatus("dibatalkan")).toBe(true);
    expect(canChangeOrderStatus("selesai", "diproses")).toBe(false);
    expect(canChangeOrderStatus("dibatalkan", "menunggu_pembayaran")).toBe(false);
  });

  it("does not count staying on the same status as a change", () => {
    expect(canChangeOrderStatus("diproses", "diproses")).toBe(false);
  });
});

describe("Club Store product draft rules", () => {
  it("builds a URL slug from a product name", () => {
    expect(normalizeSlug("  Jersey Official Newton BC 2026! ")).toBe("jersey-official-newton-bc-2026");
    expect(normalizeSlug("Overgrip Anti-Slip")).toBe("overgrip-anti-slip");
  });

  it("turns the sizes field into a de-duplicated list", () => {
    expect(parseSizes("S, M , L, S")).toEqual(["S", "M", "L"]);
    expect(parseSizes("")).toEqual([]);
  });

  it("rejects an empty draft with a message for every required field", () => {
    const errors = validateProductDraft({ ...emptyProductDraft, price: "", stock: "" });
    expect(errors.name).toBe("Nama produk wajib diisi.");
    expect(errors.slug).toBe("Slug wajib diisi.");
    expect(errors.price).toBe("Harga harus angka dan tidak boleh negatif.");
    expect(errors.stock).toBe("Stok harus angka bulat dan tidak boleh negatif.");
  });

  it("accepts a complete draft", () => {
    const errors = validateProductDraft({
      ...emptyProductDraft,
      name: "Wristband Athletic Newton BC",
      slug: "wristband-athletic-newton-bc",
      category: "Aksesoris",
      price: "35000",
      stock: "16",
    });
    expect(errors).toEqual({});
  });

  it("rejects a negative price and a fractional stock", () => {
    expect(validateProductDraft({ ...emptyProductDraft, name: "A", slug: "a", price: "-1" }).price).toBeDefined();
    expect(validateProductDraft({ ...emptyProductDraft, name: "A", slug: "a", stock: "1.5" }).stock).toBeDefined();
  });
});
