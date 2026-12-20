import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

export function useTicketClock() {
  const [now, setNow] = useState(Date.now);
  useFocusEffect(
    useCallback(() => {
      setNow(Date.now());
      const timer = setInterval(() => setNow(Date.now()), 30000);
      return () => clearInterval(timer);
    }, []),
  );
  return now;
}
