
type RefreshListener = () => void | Promise<unknown>;

const listeners = new Set<RefreshListener>();

let refreshing = false;
let refreshAgain = false;

export function subscribeScheduleUpdates(
  listener: RefreshListener
): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export async function refreshScheduleData(): Promise<void> {
  if (refreshing) {
    refreshAgain = true;
    return;
  }

  refreshing = true;

  try {
    do {
      refreshAgain = false;

      await Promise.allSettled(
        Array.from(listeners).map(
          async (listener) => {
            await listener();
          }
        )
      );
    } while (refreshAgain);
  } finally {
    refreshing = false;
  }
}
