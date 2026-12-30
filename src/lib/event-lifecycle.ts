// The club database gains `events.status` / `events.deleted_at` with the
// schedule-lifecycle migration. Until that migration has run there, Postgres
// answers 42703 (undefined column); callers then retry without those columns
// and treat every event as active, so the schedule keeps loading.
export function lifecycleColumnsMissing(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "42703"
  );
}

export type EventLifecycle = { status?: string | null; deleted_at?: string | null };

/** Rows without lifecycle columns count as active and not deleted. */
export function eventIsActive(event: EventLifecycle | null | undefined): boolean {
  if (!event) return false;
  return (event.status ?? "active") === "active" && (event.deleted_at ?? null) === null;
}
