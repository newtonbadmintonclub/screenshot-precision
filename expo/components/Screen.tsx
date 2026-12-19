import { View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";

/** The screen's own title, in the club's display face. */
export function ScreenTitle({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="px-margin pb-inset font-display text-[28px] leading-[34px] text-foreground">
      {children}
    </Text>
  );
}

export function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <View className="gap-item px-margin" accessibilityLabel="Memuat">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} className="h-[64px] rounded-control bg-muted" />
      ))}
    </View>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View className="items-start gap-item px-margin">
      <Text className="text-[15px] leading-[21px] text-muted-foreground">{message}</Text>
      <Button variant="tinted" onPress={onRetry}>
        Coba lagi
      </Button>
    </View>
  );
}
