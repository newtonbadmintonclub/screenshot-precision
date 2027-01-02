// Turn-calling rules for match day, shared by the Admin board, the WhatsApp summary
// and the phone's turn card. A court's queue is its matches in match_no order.

export type QueueMatch = { id: string; match_no: number; court: string; status: string };
export type TurnState = "playing" | "ready" | "waiting" | "done";
export type Turn = { state: TurnState; /** Matches on the same court that still come first. */ ahead: number };

const byNumber = (a: QueueMatch, b: QueueMatch) => a.match_no - b.match_no;

/** Playing = started by Admin; ready = the next planned match on its court; waiting = later in that queue. */
export function turnStates(matches: QueueMatch[]): Map<string, Turn> {
  const result = new Map<string, Turn>();
  const courts = new Map<string, QueueMatch[]>();
  for (const match of matches) {
    const queue = courts.get(match.court) ?? [];
    queue.push(match);
    courts.set(match.court, queue);
  }
  for (const queue of courts.values()) {
    const playing = queue.filter((match) => match.status === "in_progress").length;
    let planned = 0;
    for (const match of [...queue].sort(byNumber)) {
      if (match.status === "in_progress") result.set(match.id, { state: "playing", ahead: 0 });
      else if (match.status === "planned") {
        result.set(match.id, { state: planned === 0 ? "ready" : "waiting", ahead: playing + planned });
        planned += 1;
      } else result.set(match.id, { state: "done", ahead: 0 });
    }
  }
  return result;
}

/** The match Admin calls in when a court frees up. */
export function nextOnCourt(matches: QueueMatch[], court: string): QueueMatch | undefined {
  return matches.filter((match) => match.court === court && match.status === "planned").sort(byNumber)[0];
}

const rank: Record<TurnState, number> = { playing: 0, ready: 1, waiting: 2, done: 3 };

/** The one match a player should look at now: playing first, then ready, then the nearest wait. */
export function playerTurn<T extends QueueMatch>(matches: T[], mine: Iterable<string>): { match: T; turn: Turn } | null {
  const states = turnStates(matches);
  const own = new Set(mine);
  const open = matches
    .filter((match) => own.has(match.id))
    .map((match) => ({ match, turn: states.get(match.id) ?? { state: "done" as const, ahead: 0 } }))
    .filter((item) => item.turn.state !== "done")
    .sort((a, b) => rank[a.turn.state] - rank[b.turn.state] || byNumber(a.match, b.match));
  return open[0] ?? null;
}

/** The short text Admin posts to the WhatsApp group. */
export function turnSummary(title: string, matches: QueueMatch[], teams: (id: string) => string): string {
  const states = turnStates(matches);
  const line = (match: QueueMatch) => `• ${match.court}: ${teams(match.id)} (Partai ${match.match_no})`;
  const pick = (state: TurnState) =>
    [...matches].sort((a, b) => a.court.localeCompare(b.court, "id-ID") || byNumber(a, b))
      .filter((match) => states.get(match.id)?.state === state).map(line);
  const playing = pick("playing");
  const ready = pick("ready");
  const lines = [`UPDATE GILIRAN — ${title}`, "", "Sedang main:", ...(playing.length ? playing : ["• Belum ada"])];
  if (ready.length) {
    lines.push("", "Bersiap berikutnya:", ...ready, "", "Yang bersiap, mohon menuju pinggir lapangan ya.");
  } else if (!playing.length) {
    lines.push("", "Semua partai sudah selesai. Terima kasih!");
  } else {
    lines.push("", "Ini partai terakhir di antrean.");
  }
  return lines.join("\n");
}
