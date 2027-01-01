import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";

import { BackendUnavailableError } from "./lovable-api";

type State<T> = {
  data: T | undefined;
  error: string | null;
  loading: boolean;
  refreshing: boolean;
};

/** Loads on focus and on pull-to-refresh; keeps the last data on screen while it reloads. */
export function useApi<T>(load: () => Promise<T>, what: string, enabled = true) {
  const [state, setState] = useState<State<T>>({
    data: undefined,
    error: null,
    loading: enabled,
    refreshing: false,
  });
  const sequence = useRef(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  const run = useCallback(
    async (pulled: boolean) => {
      const current = ++sequence.current;
      setState((s) => ({ ...s, error: null, loading: s.data === undefined, refreshing: pulled }));
      try {
        const data = await loadRef.current();
        if (current !== sequence.current) return;
        setState({ data, error: null, loading: false, refreshing: false });
      } catch (error) {
        if (current !== sequence.current) return;
        const message =
          error instanceof BackendUnavailableError
            ? "Data klub belum tersedia di pratinjau ini."
            : `${what} belum bisa dimuat. Periksa koneksi lalu coba lagi.`;
        setState((s) => ({ ...s, error: message, loading: false, refreshing: false }));
      }
    },
    [what],
  );

  useFocusEffect(
    useCallback(() => {
      if (enabled) void run(false);
      else setState({ data: undefined, error: null, loading: false, refreshing: false });
    }, [enabled, run]),
  );

  const refresh = useCallback(() => run(true), [run]);
  const retry = useCallback(() => run(false), [run]);
  return { ...state, refresh, retry };
}
