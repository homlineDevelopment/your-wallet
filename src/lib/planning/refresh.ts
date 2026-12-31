/** Per-mounted-account read coalescing. Never caches authorization or data on the server. */
export function createOverviewRefresh<T>(load: () => Promise<T>, publish: (value: T) => void, now = Date.now, ttl = 30000, cacheable: (value: T) => boolean = () => true) {
  let loadedAt: number | null = null;
  let generation = 0;
  let pending: Promise<void> | null = null;
  let refreshAfterPending = false;
  let value: T | undefined;
  function hydrate(next: T) {
    generation++;
    loadedAt = cacheable(next) ? now() : null;
    refreshAfterPending = false;
    value = next;
    publish(next);
  }
  function refresh(force = false): Promise<void> {
    if (force) invalidate();
    if (pending) return pending;
    if (loadedAt !== null && now() - loadedAt < ttl) return Promise.resolve();
    const started = generation;
    pending = (async () => {
      try {
        const result = await load();
        // A mutation or fresh server-rendered snapshot supersedes older reads.
        if (started === generation) hydrate(result);
      } finally {
        pending = null;
        if (refreshAfterPending) {
          refreshAfterPending = false;
          await refresh();
        }
      }
    })();
    return pending;
  }
  function invalidate() {
    value = undefined;
    generation++;
    loadedAt = null;
    if (pending) refreshAfterPending = true;
  }
  return { hydrate, refresh, invalidate, value: () => value };
}
