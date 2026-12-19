import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { SegmentedControl } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { signIn, signUp } from "@/lib/newton-auth";
import { space } from "@/lib/theme";

type Mode = "masuk" | "daftar";

export default function MasukScreen() {
  const [mode, setMode] = useState<Mode>("masuk");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  async function submit() {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setMessage({ text: "Tulis alamat email yang benar.", error: true });
    if (password.length < 6) return setMessage({ text: "Kata sandi minimal 6 karakter.", error: true });
    if (mode === "daftar" && name.trim().length < 2) return setMessage({ text: "Tulis nama kamu.", error: true });
    setBusy(true);
    setMessage(null);
    if (mode === "masuk") {
      const error = await signIn(email, password);
      setBusy(false);
      if (error) return setMessage({ text: error, error: true });
      router.back();
      return;
    }
    const result = await signUp(email, password, name);
    setBusy(false);
    if (result.error) return setMessage({ text: result.error, error: true });
    if (result.needsConfirmation) {
      setMode("masuk");
      return setMessage({ text: "Akun dibuat. Buka email konfirmasi dari klub, lalu masuk di sini.", error: false });
    }
    router.back();
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { padding: space.margin, gap: space.item }]}
      >
        <SegmentedControl
          options={[
            { label: "Masuk", value: "masuk" },
            { label: "Buat akun", value: "daftar" },
          ]}
          value={mode}
          onChange={(value) => {
            setMode(value);
            setMessage(null);
          }}
        />
        {mode === "daftar" ? (
          <Input
            accessibilityLabel="Nama lengkap"
            placeholder="Nama lengkap"
            value={name}
            onChangeText={setName}
            textContentType="name"
            autoComplete="name"
          />
        ) : null}
        <Input
          accessibilityLabel="Email"
          placeholder="Email"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="emailAddress"
          autoComplete="email"
        />
        <Input
          accessibilityLabel="Kata sandi"
          placeholder="Kata sandi"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          textContentType={mode === "masuk" ? "password" : "newPassword"}
          autoComplete={mode === "masuk" ? "current-password" : "new-password"}
          onSubmitEditing={() => void submit()}
        />
        {message ? (
          <Text className={message.error ? "text-[15px] leading-[21px] text-destructive" : "text-[15px] leading-[21px] text-foreground"}>
            {message.text}
          </Text>
        ) : null}
        <View className="pt-stack">
          <Button disabled={busy} onPress={() => void submit()}>
            {busy ? "Sebentar…" : mode === "masuk" ? "Masuk" : "Buat akun"}
          </Button>
        </View>
        <Text className="text-[13px] leading-[18px] text-muted-foreground">
          Akun ini sama dengan akun di website Newton BC. Daftar lewat Google di website? Buat kata sandi dulu lewat
          "Lupa kata sandi" di website.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
