
import { newtonSupabase } from "../lib/newton-auth";
import { refreshScheduleData } from "../lib/schedule-sync";
import { useScheduleRealtime } from "../hooks/use-schedule-realtime";

function ActiveScheduleRealtimeSync({
  client,
}: {
  client: NonNullable<typeof newtonSupabase>;
}) {
  useScheduleRealtime(
    client,
    refreshScheduleData,
    true
  );

  return null;
}

export function ScheduleRealtimeSync() {
  if (!newtonSupabase) {
    return null;
  }

  return (
    <ActiveScheduleRealtimeSync
      client={newtonSupabase}
    />
  );
}
