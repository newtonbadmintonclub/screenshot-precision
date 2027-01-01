import { AppState } from "react-native";
import { useCallback } from "react";
import { useFocusEffect } from "expo-router";
import { watchScheduleUpdates } from "./newton-auth";

const POLL_MS = 60_000;

// Realtime only invalidates; the existing filtered public API reads data.
export function subscribeScheduleUpdates(refresh: () => unknown): () => void {
  let active = true;
  const run = () => { if (active && AppState.currentState === "active") void refresh(); };
  const appState = AppState.addEventListener("change", (state) => { if(state === "active") run(); });
  const timer = setInterval(run, POLL_MS);
  let stopRealtime: (() => void) | undefined;
  try { stopRealtime = watchScheduleUpdates(run); } catch { /* polling fallback */ }
  return () => { active = false; stopRealtime?.(); appState.remove(); clearInterval(timer); };
}

export function useScheduleUpdates(refresh: () => unknown, enabled = true) {
  useFocusEffect(useCallback(() => {
    if (enabled) return subscribeScheduleUpdates(refresh);
    return undefined;
  },[refresh, enabled]));
}
