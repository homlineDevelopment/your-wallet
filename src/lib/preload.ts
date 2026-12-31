/** Fetch only UI code on pointer, touch or keyboard intent. The normal dynamic
 * import still handles rendering and errors. Never prefetch private records. */
export function preloadOnIntent(load: () => Promise<unknown>) {
  let started = false;
  function prepare() {
    if (started) return;
    started = true;
    void load().catch(() => { started = false; });
  }
  return { onPointerEnter: prepare, onPointerDown: prepare, onFocus: prepare };
}
