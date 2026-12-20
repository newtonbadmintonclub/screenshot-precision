import { useState } from "react";
import { SymbolView } from "expo-symbols";
import { symbolProps } from "@/lib/symbols";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { useWindowDimensions, FlatList, Pressable, RefreshControl, View } from "react-native";

import { LoadError, ScreenTitle, SkeletonRows } from "@/components/Screen";
import { Text } from "@/components/ui/Text";
import { listProducts, type ListProductsOutput } from "@/lib/api.gen";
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
      accessibilityLabel={`${product.name}, ${formatRp(product.price)}. ${product.stock <= 0 ? "Stok habis" : "Buka di website"}`}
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
          <Text className="text-[13px] font-semibold text-foreground">Buka toko ↗</Text>
        )}
      </View>
    </Pressable>
  );
}

export default function StoreScreen() {
  const insets = useTabInsets();
  const { width } = useWindowDimensions();
  const columns = width < 340 ? 1 : 2;
  const itemWidth =
    (Math.min(width, READABLE_WIDTH) - 2 * space.margin - (columns - 1) * space.item) / columns;
  const [filter, setFilter] = useState<string | null>(null);
  const { data, error, loading, refreshing, refresh, retry } = useApi(listProducts, "Club Store");
  const products = data?.products ?? [];

  const categories = Array.from(new Set(products.map((p) => p.category)));
  const active = filter && categories.includes(filter) ? filter : null;
  return (
    <FlatList
      key={columns}
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, insets]}
      numColumns={columns}
      columnWrapperStyle={
        columns > 1
          ? { gap: space.item, paddingHorizontal: space.margin, marginBottom: space.item }
          : undefined
      }
      data={active ? products.filter((p) => p.category === active) : products}
      keyExtractor={(product) => product.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      renderItem={({ item }) => (
        <ProductCard
          product={item}
          width={itemWidth}
          onPress={() => data && void WebBrowser.openBrowserAsync(data.storeUrl)}
        />
      )}
      ListHeaderComponent={
        <View>
          <ScreenTitle>Club Store</ScreenTitle>
          {products.length > 0 ? (
            <Text className="px-margin pb-margin text-[15px] leading-[21px] text-muted-foreground">
              Pilih barang untuk memesan dan membayar di website klub. Ambil saat mabar.
            </Text>
          ) : null}
          {categories.length > 1 && (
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
