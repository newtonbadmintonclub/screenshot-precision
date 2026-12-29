
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/newton-client";

export function useScheduleRealtime() {
  const queryClient = useQueryClient();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const refresh = () => {
      clearTimeout(timer);

      timer = setTimeout(() => {
        void queryClient.invalidateQueries();
      }, 300);
    };

    const channel = supabase
      .channel(`website-schedule-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "events",
        },
        refresh
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          refresh();
        }
      });

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refresh();
      }
    };

    window.addEventListener("online", refresh);

    document.addEventListener(
      "visibilitychange",
      onVisibilityChange
    );

    // Fallback apabila perubahan tidak diterima
    // melalui Realtime atau koneksi terputus.
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        refresh();
      }
    }, 30000);

    return () => {
      clearTimeout(timer);
      clearInterval(interval);

      window.removeEventListener("online", refresh);

      document.removeEventListener(
        "visibilitychange",
        onVisibilityChange
      );

      void supabase.removeChannel(channel);
    };
  }, [queryClient]);
}
