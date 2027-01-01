import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "./newton-client";

let sequence = 0;

// The Realtime payload contains only an opaque revision. Fetch the public
// schedule through its existing filtered API instead of trusting any payload.
export function useScheduleUpdates() {
  const queryClient = useQueryClient();
  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (active) void queryClient.invalidateQueries({queryKey:["events"]});
    };
    try {
      const channel = supabase.channel("newton-schedule-" + ++sequence)
        .on("postgres_changes", {event:"UPDATE",schema:"public",table:"newton_schedule_signal"}, refresh)
        .subscribe(status => { if(status==="SUBSCRIBED") refresh(); });
      return () => { active = false; void supabase.removeChannel(channel); };
    } catch {
      // Query polling remains active when configuration or Realtime is unavailable.
      return () => { active = false; };
    }
  }, [queryClient]);
}
