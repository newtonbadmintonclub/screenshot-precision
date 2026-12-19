import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { FlatList, Pressable, RefreshControl, View } from "react-native";

import { LoadError, ScreenTitle, SkeletonRows } from "@/components/Screen";
import { Text } from "@/components/ui/Text";
import { listProducts, type ListProductsOutput } from "@/lib/api.gen";
import { formatRp } from "@/lib/format";
import { useColumns } from "@/lib/layout";
import { useTabInsets } from "@/lib/tab-insets";
import { space } from "@/lib/theme";
import { useApi } from "@/lib/use-api";

type Product = ListProductsOutput["products"][number];

const PHOTOS: Record<string, number> = {
  "jersey-official-2026": require("../../assets/products/product-jersey.webp"),
  "shuttlecock-pro-speed-77": require("../../assets/products/product-shuttle.webp"),
  "overgrip-anti-slip": require("../../assets/products/product-grip.webp"),
  "wristband-athletic": require("../../assets/products/product-wrist.webp"),
};

function ProductCard({ product, width, onPress }: { product: Product; width: number; onPress: () => void }) {
  const photo = PHOTOS[product.slug];
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${product.name}, ${formatRp(product.price)}. Buka di website`}
      onPress={onPress}
      style={{ width }}
      className="min-h-[44px] gap-stack active:opacity-80"
    >
      {photo ? (
        <Image
          source={photo}
          contentFit="cover"
          transition={200}
          style={{ width, height: width, borderRadius: 22 }}
          className="border-hairline border-border"
        />
      ) : (
        <View style={{ width, height: width }} className="items-center justify-center rounded-card bg-muted">
          <Text className="px-item text-center text-[13px] text-muted-foreground">{product.category}</Text>
        </View>
      )}
      <View>
        <Text className="text-[15px] font-semibold leading-[21px] text-foreground">{product.name}</Text>
        <Text className="font-heading text-[17px] text-foreground">{formatRp(product.price)}</Text>
        {product.stock <= 0 ? <Text className="text-[13px] text-muted-foreground">Stok habis</Text> : null}
      </View>
    </Pressable>
  );
}

export default function StoreScreen() {
  const insets = useTabInsets();
  const { columns, width: itemWidth } = useColumns(150);
  const { data, error, loading, refreshing, refresh, retry } = useApi(listProducts, "Club Store");
  const products = data?.products ?? [];

  return (
    <FlatList
      key={columns}
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={insets}
      numColumns={columns}
      columnWrapperStyle={columns > 1 ? { gap: space.item, paddingHorizontal: space.margin, marginBottom: space.group } : undefined}
      data={products}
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
