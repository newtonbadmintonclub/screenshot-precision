import { router, useIsFocused } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { GoogleButton } from "@/components/GoogleButton";
import { SegmentedControl } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { signIn, signInWithGoogle, signUp, useSession } from "@/lib/newton-auth";
import { space } from "@/lib/theme";

type Mode = "masuk" | "daftar";

export default function MasukScreen() {
  const [mode, setMode] = useState<Mode>("masuk");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  // One way out for every sign-in method: leave once a session exists and this screen is on top.
  // (On Android the Google link briefly opens the callback route above this one.)
  const { session } = useSession();
  const focused = useIsFocused();
  const left = useRef(false);
  useEffect(() => {
    if (!session || !focused || left.current) return;
    left.current = true;
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [session, focused]);

  async function google() {
    setBusy(true);
    setMessage(null);
    const error = await signInWithGoogle();
    setBusy(false);
    if (error) setMessage({ text: error, error: true });
  }

  async function submit() {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setMessage({ text: "Tulis alamat email yang benar.", error: true });
    if (!password) return setMessage({ text: "Tulis kata sandi kamu.", error: true });
    if (mode === "daftar" && password.length < 12) return setMessage({ text: "Kata sandi minimal 12 karakter.", error: true });
    if (mode === "daftar" && name.trim().length < 2) return setMessage({ text: "Tulis nama kamu.", error: true });
    setBusy(true);
    setMessage(null);
    if (mode === "masuk") {
      const error = await signIn(email, password);
      setBusy(false);
      if (error) setMessage({ text: error, error: true });
      return;
    }
    const result = await signUp(email, password, name);
    setBusy(false);
    if (result.error) return setMessage({ text: result.error, error: true });
    if (result.needsConfirmation) {
      setMode("masuk");
      setMessage({ text: "Akun dibuat. Buka email konfirmasi dari klub, lalu masuk di sini.", error: false });
    }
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
          placeholder={mode === "daftar" ? "Kata sandi (min. 12 karakter)" : "Kata sandi"}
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
        <View className="flex-row items-center gap-3 py-1">
          <View className="h-px flex-1 bg-border" />
          <Text className="text-[13px] leading-[18px] text-muted-foreground">atau</Text>
          <View className="h-px flex-1 bg-border" />
        </View>
        <GoogleButton disabled={busy} onPress={() => void google()} />
        <Text className="text-[13px] leading-[18px] text-muted-foreground">
          Akun ini sama dengan akun di website Newton BC — pakai email atau akun Google yang sama.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
