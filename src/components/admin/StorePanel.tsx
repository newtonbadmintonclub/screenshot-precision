import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ClipboardList,
  Clock3,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/lib/newton-client";
import { formatDateTime, formatRp } from "@/lib/brand";
import {
  canChangeOrderStatus,
  emptyProductDraft,
  isFinalOrderStatus,
  normalizeSlug,
  ORDER_STATUSES,
  ORDER_STATUS_LABEL,
  parseSizes,
  validateProductDraft,
  type OrderStatus,
  type ProductDraft,
} from "@/lib/store-rules";

type Product = {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  price: number;
  stock: number;
  badge: string | null;
  sizes: string[];
  sort_order: number;
  created_at: string;
};

type Order = {
  id: string;
  code: string;
  user_id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  size: string | null;
  unit_price: number;
  total: number;
  note: string | null;
  status: string;
  created_at: string;
};

const LOW_STOCK_LIMIT = 5;

const inputClass =
  "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-teal";
const textareaClass =
  "min-h-20 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-teal";

function asOrderStatus(value: string): OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(value) ? (value as OrderStatus) : "menunggu_pembayaran";
}

const STATUS_STYLE: Record<OrderStatus, string> = {
  menunggu_pembayaran: "border-orange-200 bg-orange-50 text-orange-700",
  diproses: "border-sky-200 bg-sky-50 text-sky-700",
  selesai: "border-emerald-200 bg-emerald-50 text-emerald-700",
  dibatalkan: "border-slate-200 bg-slate-100 text-slate-600",
};

export function StorePanel() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<"products" | "orders">("products");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [draft, setDraft] = useState<ProductDraft>(emptyProductDraft);
  const [slugTouched, setSlugTouched] = useState(false);

  const products = useQuery({
    queryKey: ["admin-store-products"],
    queryFn: async () => {
      const { data, error } = await supabase.from("products").select("*").order("sort_order");
      if (error) throw error;
      return (data ?? []) as unknown as Product[];
    },
  });

  const orders = useQuery({
    queryKey: ["admin-store-orders"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as unknown as Order[];
    },
  });

  const profiles = useQuery({
    queryKey: ["admin-store-profiles"],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id, full_name");
      if (error) throw error;
      return new Map((data ?? []).map((row) => [row.id, row.full_name]));
    },
  });

  const rows = products.data ?? [];
  const orderRows = orders.data ?? [];
  const names = profiles.data ?? new Map<string, string>();

  const categories = useMemo(() => Array.from(new Set(rows.map((row) => row.category))).sort(), [rows]);
  const filtered = rows.filter(
    (row) =>
      (category === "all" || row.category === category) &&
      (!search.trim() ||
        [row.name, row.slug, row.category].some((value) => value.toLowerCase().includes(search.toLowerCase()))),
  );

  const lowStock = rows.filter((row) => row.stock <= LOW_STOCK_LIMIT);
  const awaitingPayment = orderRows.filter((row) => asOrderStatus(row.status) === "menunggu_pembayaran");

  const saveProduct = useMutation({
    mutationFn: async () => {
      const errors = validateProductDraft(draft);
      if (Object.keys(errors).length > 0) throw new Error(Object.values(errors)[0] ?? "Periksa kembali isian produk.");

      const payload = {
        name: draft.name.trim(),
        slug: normalizeSlug(draft.slug),
        category: draft.category.trim(),
        description: draft.description.trim(),
        price: Math.round(Number(draft.price)),
        stock: Math.round(Number(draft.stock)),
        badge: draft.badge.trim() || null,
        sizes: parseSizes(draft.sizes),
        sort_order: draft.sort_order === "" ? 0 : Math.round(Number(draft.sort_order)),
      };

      const { error } = editing
        ? await supabase.from("products").update(payload).eq("id", editing.id)
        : await supabase.from("products").insert(payload);
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["admin-store-products"] });
      closeDialog();
    },
  });

  const deleteProduct = useMutation({
    mutationFn: async (product: Product) => {
      const { count, error: countError } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("product_id", product.id);
      if (countError) throw countError;
      if ((count ?? 0) > 0) {
        throw new Error("Produk tidak dapat dihapus karena sudah memiliki pesanan. Ubah statusnya atau arsipkan saja.");
      }
      const { error } = await supabase.from("products").delete().eq("id", product.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["admin-store-products"] });
    },
  });

  const setOrderStatus = useMutation({
    mutationFn: async ({ order, status }: { order: Order; status: OrderStatus }) => {
      if (!canChangeOrderStatus(asOrderStatus(order.status), status)) {
        throw new Error("Status pesanan ini sudah final dan tidak dapat diubah lagi.");
      }
      const { error } = await supabase.from("orders").update({ status }).eq("id", order.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["admin-store-orders"] });
    },
  });

  function openNew() {
    setEditing(null);
    setDraft(emptyProductDraft);
    setSlugTouched(false);
    setDialogOpen(true);
  }

  function openEdit(product: Product) {
    setEditing(product);
    setDraft({
      name: product.name,
      slug: product.slug,
      category: product.category,
      description: product.description,
      price: String(product.price),
      stock: String(product.stock),
      badge: product.badge ?? "",
      sizes: product.sizes.join(", "),
      sort_order: String(product.sort_order),
    });
    setSlugTouched(true);
    setDialogOpen(true);
  }

  function closeDialog() {
    setDialogOpen(false);
    setEditing(null);
    setDraft(emptyProductDraft);
    setSlugTouched(false);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          Kelola katalog Club Store dan pesanan pemain. Katalog ini yang tampil di halaman /store.
        </p>
        <Button onClick={openNew} className="bg-orange-500 text-white hover:bg-orange-600">
          <Plus className="mr-2 h-4 w-4" /> Tambah Produk
        </Button>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total Produk" value={products.isLoading ? "—" : rows.length.toLocaleString("id-ID")} icon={<ShoppingBag />} />
        <Stat
          label="Stok Menipis"
          value={products.isLoading ? "—" : lowStock.length.toLocaleString("id-ID")}
          icon={<AlertTriangle />}
          warning={lowStock.length > 0}
        />
        <Stat label="Total Pesanan" value={orders.isLoading ? "—" : orderRows.length.toLocaleString("id-ID")} icon={<ClipboardList />} />
        <Stat
          label="Menunggu Pembayaran"
          value={orders.isLoading ? "—" : awaitingPayment.length.toLocaleString("id-ID")}
          icon={<Clock3 />}
          warning={awaitingPayment.length > 0}
        />
      </section>

      <Card className="overflow-hidden rounded-2xl border-slate-200 bg-white shadow-sm">
        <CardHeader className="gap-4 border-b border-slate-100 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="font-display text-lg text-[#142b4d]">
                {tab === "products" ? "Katalog Produk" : "Pesanan Club Store"}
              </CardTitle>
              <p className="mt-1 text-sm text-slate-500">
                {tab === "products"
                  ? "Produk, harga, stok, dan ukuran yang dijual ke pemain."
                  : "Pesanan pemain beserta status pengelolaannya."}
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant={tab === "products" ? "default" : "outline"} onClick={() => setTab("products")}>
                Produk
              </Button>
              <Button size="sm" variant={tab === "orders" ? "default" : "outline"} onClick={() => setTab("orders")}>
                Pesanan
              </Button>
            </div>
          </div>

          {tab === "products" && (
            <div className="flex flex-wrap gap-2">
              <label className="flex h-10 min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-slate-200 px-3">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cari nama, slug, kategori..."
                  aria-label="Cari produk"
                  className="w-full bg-transparent text-sm outline-none"
                />
              </label>
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                aria-label="Saring kategori"
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm"
              >
                <option value="all">Semua Kategori</option>
                {categories.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </div>
          )}
        </CardHeader>

        <CardContent className="p-0">
          {tab === "products" ? (
            products.isLoading ? (
              <Loading />
            ) : products.isError ? (
              <ErrorBox message={products.error.message} />
            ) : filtered.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Produk</th>
                      <th className="px-4 py-3">Kategori</th>
                      <th className="px-4 py-3">Harga</th>
                      <th className="px-4 py-3">Stok</th>
                      <th className="px-4 py-3">Ukuran</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map((product) => (
                      <tr key={product.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#142b4d]">{product.name}</p>
                          <p className="text-xs text-slate-500">/{product.slug}</p>
                          {product.badge && (
                            <Badge variant="outline" className="mt-1 border-teal-200 bg-teal-50 text-teal-700">
                              {product.badge}
                            </Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{product.category}</td>
                        <td className="px-4 py-3 font-semibold text-[#142b4d]">{formatRp(product.price)}</td>
                        <td className="px-4 py-3">
                          <span className="font-bold text-[#142b4d]">{product.stock}</span>
                          {product.stock <= LOW_STOCK_LIMIT && (
                            <Badge className="mt-1 bg-orange-100 text-orange-700">Stok menipis</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{product.sizes.length ? product.sizes.join(", ") : "—"}</td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            <Button size="icon" variant="ghost" aria-label={`Edit ${product.name}`} onClick={() => openEdit(product)}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label={`Hapus ${product.name}`}
                              onClick={() => {
                                if (window.confirm(`Hapus produk "${product.name}"?`)) deleteProduct.mutate(product);
                              }}
                            >
                              <Trash2 className="h-4 w-4 text-slate-400" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-12 text-center">
                <ShoppingBag className="mx-auto h-9 w-9 text-slate-300" />
                <p className="mt-3 font-semibold text-slate-700">Belum ada produk</p>
                <p className="mt-1 text-sm text-slate-500">Tambahkan produk pertama untuk mulai menjual di Club Store.</p>
              </div>
            )
          ) : orders.isLoading ? (
            <Loading />
          ) : orders.isError ? (
            <ErrorBox message={orders.error.message} />
          ) : orderRows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Pesanan</th>
                    <th className="px-4 py-3">Pemain</th>
                    <th className="px-4 py-3">Produk</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orderRows.map((order) => {
                    const status = asOrderStatus(order.status);
                    const nextStatuses = ORDER_STATUSES.filter((next) => canChangeOrderStatus(status, next));
                    return (
                      <tr key={order.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#142b4d]">{order.code}</p>
                          <p className="text-xs text-slate-500">{formatDateTime(order.created_at)}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{names.get(order.user_id) ?? "—"}</td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#142b4d]">{order.product_name}</p>
                          <p className="text-xs text-slate-500">
                            {order.quantity}x{order.size ? ` • ${order.size}` : ""}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#142b4d]">{formatRp(order.total)}</td>
                        <td className="px-4 py-3">
                          <Badge variant="outline" className={STATUS_STYLE[status]}>
                            {ORDER_STATUS_LABEL[status]}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          {isFinalOrderStatus(status) ? (
                            <p className="text-right text-xs text-slate-400">Selesai diproses</p>
                          ) : (
                            <div className="flex justify-end gap-1">
                              {nextStatuses.map((next) => (
                                <Button
                                  key={next}
                                  size="sm"
                                  variant="outline"
                                  disabled={setOrderStatus.isPending}
                                  onClick={() => setOrderStatus.mutate({ order, status: next })}
                                >
                                  {ORDER_STATUS_LABEL[next]}
                                </Button>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-12 text-center text-sm text-slate-500">Belum ada pesanan Club Store.</div>
          )}
        </CardContent>
      </Card>

      {deleteProduct.isError && <ErrorBox message={deleteProduct.error.message} />}
      {setOrderStatus.isError && <ErrorBox message={setOrderStatus.error.message} />}

      {dialogOpen && (
        <Modal title={editing ? "Edit Produk Club Store" : "Tambah Produk Club Store"} onClose={closeDialog}>
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              saveProduct.mutate();
            }}
          >
            <Field label="Nama Produk" wide>
              <input
                required
                autoFocus
                value={draft.name}
                onChange={(event) => {
                  const name = event.target.value;
                  setDraft((current) => ({ ...current, name, slug: slugTouched ? current.slug : normalizeSlug(name) }));
                }}
                className={inputClass}
                placeholder="Contoh: Jersey Official Newton BC 2026"
              />
            </Field>
            <Field label="Slug (alamat URL)">
              <input
                required
                value={draft.slug}
                onChange={(event) => {
                  setSlugTouched(true);
                  setDraft((current) => ({ ...current, slug: event.target.value }));
                }}
                className={inputClass}
                placeholder="jersey-official-2026"
              />
            </Field>
            <Field label="Kategori">
              <input
                required
                value={draft.category}
                onChange={(event) => setDraft((current) => ({ ...current, category: event.target.value }))}
                className={inputClass}
                placeholder="Apparel, Shuttlecock, Aksesoris"
              />
            </Field>
            <Field label="Harga (Rp)">
              <input
                required
                type="number"
                min="0"
                value={draft.price}
                onChange={(event) => setDraft((current) => ({ ...current, price: event.target.value }))}
                className={inputClass}
                placeholder="145000"
              />
            </Field>
            <Field label="Stok">
              <input
                required
                type="number"
                min="0"
                value={draft.stock}
                onChange={(event) => setDraft((current) => ({ ...current, stock: event.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Label (opsional)">
              <input
                value={draft.badge}
                onChange={(event) => setDraft((current) => ({ ...current, badge: event.target.value }))}
                className={inputClass}
                placeholder="Best Seller"
              />
            </Field>
            <Field label="Urutan Tampil">
              <input
                type="number"
                min="0"
                value={draft.sort_order}
                onChange={(event) => setDraft((current) => ({ ...current, sort_order: event.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Ukuran / Varian (pisahkan dengan koma)" wide>
              <input
                value={draft.sizes}
                onChange={(event) => setDraft((current) => ({ ...current, sizes: event.target.value }))}
                className={inputClass}
                placeholder="S, M, L, XL — kosongkan jika tanpa ukuran"
              />
            </Field>
            <Field label="Deskripsi" wide>
              <textarea
                value={draft.description}
                onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}
                className={textareaClass}
              />
            </Field>
            {saveProduct.isError && <p className="text-sm text-red-600 sm:col-span-2">{saveProduct.error.message}</p>}
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={closeDialog}>
                Batal
              </Button>
              <Button type="submit" disabled={saveProduct.isPending} className="bg-[#142b4d] text-white">
                {saveProduct.isPending ? "Menyimpan..." : "Simpan Produk"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function Stat({ label, value, icon, warning = false }: { label: string; value: string; icon: React.ReactNode; warning?: boolean }) {
  return (
    <Card className="rounded-2xl border-slate-200 bg-white shadow-sm">
      <CardContent className="flex items-start justify-between p-4">
        <div>
          <p className="text-xs font-semibold text-slate-500">{label}</p>
          <p className="mt-2 font-display text-2xl font-extrabold text-[#142b4d]">{value}</p>
        </div>
        <span className={`grid h-9 w-9 place-items-center rounded-xl ${warning ? "bg-orange-50 text-orange-600" : "bg-teal-50 text-teal-700"}`}>
          {icon}
        </span>
      </CardContent>
    </Card>
  );
}

function Loading() {
  return (
    <div className="space-y-3 p-5">
      {[0, 1, 2, 3].map((n) => (
        <div key={n} className="h-12 animate-pulse rounded-lg bg-slate-100" />
      ))}
    </div>
  );
}

function ErrorBox({ message }: { message: string }) {
  return <div className="m-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{message}</div>;
}

function Field({ label, children, wide = false }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className={`grid gap-1.5 text-xs font-semibold text-slate-600 ${wide ? "sm:col-span-2" : ""}`}>
      {label}
      {children}
    </label>
  );
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/40 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section role="dialog" aria-modal="true" aria-label={title} className="my-8 w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-[#142b4d]">{title}</h3>
          <Button size="icon" variant="ghost" onClick={onClose} aria-label="Tutup">
            <X className="h-4 w-4" />
          </Button>
        </div>
        {children}
      </section>
    </div>
  );
}
