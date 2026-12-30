import { AppState } from "react-native";

const POLL_MS = 60_000;

/**
 * Keeps the Jadwal screen current without a database subscription:
 * refetch through the API when the app returns to the foreground and
 * once a minute while it stays open. Returns the unsubscribe function.
 */
export function subscribeScheduleUpdates(refresh: () => unknown): () => void {
  const run = () => {
    if (AppState.currentState === "active") void refresh();
  };
  const appState = AppState.addEventListener("change", (state) => {
    if (state === "active") void refresh();
  });
  const timer = setInterval(run, POLL_MS);
  return () => {
    appState.remove();
    clearInterval(timer);
  };
}
