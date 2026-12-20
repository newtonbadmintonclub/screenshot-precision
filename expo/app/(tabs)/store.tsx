import { useState } from "react";
import { SymbolView } from "expo-symbols";
import { symbolProps } from "@/lib/symbols";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useSession } from "@/lib/newton-auth";
import { Button } from "@/components/ui/Button";
import { changeCart, type Line } from "@/lib/cart";
import { useWindowDimensions, FlatList, Pressable, RefreshControl, View } from "react-native";

import { LoadError, ScreenTitle, SkeletonRows } from "@/components/Screen";
import { Text } from "@/components/ui/Text";
import { placeOrder, listProducts, type ListProductsOutput } from "@/lib/api.gen";
import { formatRp } from "@/lib/format";
import { readable, READABLE_WIDTH } from "@/lib/layout";
import { useTabInsets } from "@/lib/tab-insets";
import { space } from "@/lib/theme";
import { useApi } from "@/lib/use-api";

type Product = ListProductsOutput["products"][number];

const PHOTOS: Record<string, number> = {
  "test-jersey": require("../../assets/products/product-jersey.webp"),
  "jersey-official-2026": require("../../assets/products/product-jersey.webp"),
  "shuttlecock-pro-speed-77": require("../../assets/products/product-shuttle.webp"),
  "overgrip-anti-slip": require("../../assets/products/product-grip.webp"),
  "wristband-athletic": require("../../assets/products/product-wrist.webp"),
};

function ProductCard({
  product,
  width,
  onPress,
}: {
  product: Product;
  width: number;
  onPress: () => void;
}) {
  const photo = PHOTOS[product.slug];
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${product.name}, ${formatRp(product.price)}. ${product.stock <= 0 ? "Stok habis" : "Lihat detail"}`}
      onPress={onPress}
      disabled={product.stock <= 0}
      style={{ width, alignSelf: "center" }}
      className="min-h-[44px] mb-item overflow-hidden rounded-card bg-card active:opacity-80"
    >
      {photo ? (
        <Image
          source={photo}
          contentFit="cover"
          transition={200}
          style={{ width, height: width, borderRadius: 0 }}
          className="border-hairline border-border"
        />
      ) : (
        <View style={{ width, height: width }} className="items-center justify-center bg-[#DFF2F3]">
          <SymbolView {...symbolProps("bag")} size={48} tintColor="#247783" />
        </View>
      )}
      <View className="gap-inline p-item">
        <Text className="text-[12px] text-muted-foreground">{product.category}</Text>
        <Text className="text-[15px] font-semibold leading-[21px] text-foreground">
          {product.name}
        </Text>
        <Text className="font-heading text-[17px] text-foreground">{formatRp(product.price)}</Text>
        {product.stock <= 0 ? (
          <Text className="text-[13px] text-muted-foreground">Stok habis</Text>
        ) : (
          <Text className="text-[13px] font-semibold text-foreground">Lihat detail →</Text>
        )}
      </View>
    </Pressable>
  );
}

export default function StoreScreen() {
  const { session } = useSession();
  return <Shop key={session?.user.id ?? "guest"} signedIn={!!session} />;
}
function Shop({ signedIn }: { signedIn: boolean }) {
  const insets = useTabInsets();
  const { width } = useWindowDimensions();
  const columns = width < 340 ? 1 : 2;
  const itemWidth =
    (Math.min(width, READABLE_WIDTH) - 2 * space.margin - (columns - 1) * space.item) / columns;
  const [filter, setFilter] = useState<string | null>(null);
  const { data, error, loading, refreshing, refresh, retry } = useApi(listProducts, "Club Store");
  const products = data?.products ?? [];

  const [cart, setCart] = useState<Line[]>([]);
  const [detail, show] = useState<string | null>(null);
  const [size, select] = useState("");
  const [basket, viewCart] = useState(false);
  const [pending, confirm] = useState<Line | null>(null);
  const [busy, lock] = useState(false);
  const [message, say] = useState("");
  const find = (id: string) => products.find((p) => p.id === id);
  const product = detail ? find(detail) : undefined;
  const total = cart.reduce((n, l) => n + (find(l.id)?.price ?? 0) * l.quantity, 0);
  const count = cart.reduce((n, l) => n + l.quantity, 0);
  function change(item: Product, variant: string, delta: number) {
    const next = changeCart(cart, item.id, variant, delta, item.stock);
    if (next === cart) {
      say("Jumlah melebihi stok atau batas 20 per ukuran.");
      return;
    }
    setCart(next);
    confirm(null);
    say("");
    if (detail) {
      show(null);
      viewCart(true);
    }
  }
  async function order(line: Line) {
    if (busy || !signedIn || pending !== line) return;
    lock(true);
    say("");
    try {
      const receipt = await placeOrder({
        productId: line.id,
        quantity: line.quantity,
        size: line.size || undefined,
      });
      setCart((old) => old.filter((l) => l !== line));
      say(
        "Pesanan " +
          receipt.code +
          " dibuat • " +
          formatRp(receipt.total) +
          ". Belum dibayar. Hubungi Admin melalui Akun.",
      );
      await refresh();
    } catch {
      say("Pesanan belum dapat dikonfirmasi. Periksa pesanan kamu sebelum mencoba lagi.");
    } finally {
      confirm(null);
      lock(false);
    }
  }
  const back = () => {
    show(null);
    viewCart(false);
    confirm(null);
    say("");
  };
  const categories = Array.from(new Set(products.map((p) => p.category)));
  const active = filter && categories.includes(filter) ? filter : null;
  return (
    <FlatList
      key={basket ? "cart" : (detail ?? columns)}
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, insets]}
      numColumns={columns}
      columnWrapperStyle={
        columns > 1
          ? { gap: space.item, paddingHorizontal: space.margin, marginBottom: space.item }
          : undefined
      }
      data={
        basket || detail ? [] : active ? products.filter((p) => p.category === active) : products
      }
      keyExtractor={(product) => product.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      renderItem={({ item }) => (
        <ProductCard
          product={item}
          width={itemWidth}
          onPress={() => {
            show(item.id);
            select("");
            say("");
          }}
        />
      )}
      ListHeaderComponent={
        <View>
          <ScreenTitle>
            {basket ? "Keranjang" : detail ? "Detail produk" : "Club Store"}
          </ScreenTitle>
          <View className="mx-margin mb-inset gap-item">
            {basket || detail ? (
              <Button variant="ghost" disabled={busy} onPress={back}>
                ← Kembali ke katalog
              </Button>
            ) : (
              <>
                <Text className="text-muted-foreground">
                  Pesan perlengkapan klub dan ambil saat mabar.
                </Text>
                <Button
                  variant="tinted"
                  onPress={() => viewCart(true)}
                >{`Keranjang (${count}) • ${formatRp(total)}`}</Button>
              </>
            )}
            {product ? (
              <View className="gap-item rounded-card bg-card p-inset">
                {PHOTOS[product.slug] ? (
                  <Image
                    source={PHOTOS[product.slug]}
                    style={{ height: 210, borderRadius: 16 }}
                    contentFit="contain"
                  />
                ) : null}
                <Text className="font-heading text-[21px]">{product.name}</Text>
                <Text>{product.description || product.category}</Text>
                <Text className="font-heading">
                  {formatRp(product.price)} · Stok {product.stock}
                </Text>
                {product.sizes.length > 0 ? (
                  <>
                    <Text>Pilih ukuran</Text>
                    <View className="flex-row flex-wrap gap-stack">
                      {product.sizes.map((v) => (
                        <Button
                          key={v}
                          accessibilityState={{ selected: v === size }}
                          variant={size === v ? "default" : "tinted"}
                          onPress={() => select(v)}
                        >
                          {v}
                        </Button>
                      ))}
                    </View>
                  </>
                ) : null}
                {signedIn ? (
                  <Button
                    onPress={() =>
                      product.sizes.length && !size
                        ? say("Pilih ukuran dulu.")
                        : change(product, size, 1)
                    }
                  >
                    Tambah ke keranjang
                  </Button>
                ) : (
                  <Button onPress={() => router.push("/masuk")}>Masuk untuk memesan</Button>
                )}
              </View>
            ) : null}
            {basket ? (
              <>
                <Text className="text-muted-foreground">
                  {cart.length
                    ? "Konfirmasi setiap produk dan ukuran secara terpisah. Keranjang disimpan selama sesi ini."
                    : "Keranjang kosong."}
                </Text>
                {cart.map((l) => {
                  const item = find(l.id);
                  return (
                    <View
                      key={JSON.stringify([l.id, l.size])}
                      className="gap-item rounded-card bg-card p-inset"
                    >
                      <Text className="font-heading">
                        {item?.name ?? "Produk tidak tersedia"} {l.size}
                      </Text>
                      <View className="flex-row flex-wrap items-center gap-item">
                        <Button
                          variant="tinted"
                          disabled={busy || !item}
                          onPress={() => item && change(item, l.size, -1)}
                        >
                          {l.quantity === 1 ? "Hapus" : "−"}
                        </Button>
                        <Text>{l.quantity}</Text>
                        <Button
                          variant="tinted"
                          disabled={busy || !item}
                          onPress={() => item && change(item, l.size, 1)}
                        >
                          +
                        </Button>
                        <Text className="font-heading">
                          {formatRp(l.quantity * (item?.price ?? 0))}
                        </Text>
                      </View>
                      {!item ? (
                        <Button
                          disabled={busy}
                          onPress={() => setCart(cart.filter((other) => other !== l))}
                        >
                          Hapus produk
                        </Button>
                      ) : l.quantity > item.stock ? (
                        <Text>Stok tidak cukup.</Text>
                      ) : pending === l ? (
                        <>
                          <Text>Pesan {l.quantity} barang ini? Pembayaran dilakukan terpisah.</Text>
                          <Button disabled={busy} onPress={() => order(l)}>
                            {busy ? "Memesan…" : "Konfirmasi pesanan"}
                          </Button>
                          <Button variant="ghost" disabled={busy} onPress={() => confirm(null)}>
                            Batal
                          </Button>
                        </>
                      ) : (
                        <Button
                          disabled={busy}
                          onPress={() => {
                            say("");
                            confirm(l);
                          }}
                        >
                          Pesan produk ini
                        </Button>
                      )}
                    </View>
                  );
                })}
                <Text className="font-heading text-[20px]">Total keranjang {formatRp(total)}</Text>
              </>
            ) : null}
            {message ? <Text accessibilityLiveRegion="polite">{message}</Text> : null}
          </View>
          {!detail && !basket && categories.length > 1 && (
            <View className="mx-margin mb-item flex-row flex-wrap gap-stack">
              {[null, ...categories].map((c) => (
                <Pressable
                  key={c ?? "all"}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active === c }}
                  onPress={() => setFilter(c)}
                  className={
                    active === c
                      ? "min-h-[44px] justify-center rounded-full bg-[#0F2544] px-inset"
                      : "min-h-[44px] justify-center rounded-full bg-secondary px-inset"
                  }
                >
                  <Text
                    className={
                      active === c
                        ? "text-[14px] font-semibold text-white"
                        : "text-[14px] font-semibold"
                    }
                  >
                    {c ?? "Semua"}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
          {loading ? <SkeletonRows count={3} /> : null}
          {error && products.length === 0 ? <LoadError message={error} onRetry={retry} /> : null}
          {!loading && !error && products.length === 0 ? (
            <Text className="px-margin text-[15px] leading-[21px] text-muted-foreground">
              Belum ada barang. Merch dan gear klub muncul di sini.
            </Text>
          ) : null}
        </View>
      }
    />
  );
}
