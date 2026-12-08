// The queue of the «Altre piattaforme» chips on a game's sheet. The request queue
// (`coda.js`) lets the latest request with priority go first: here the chips are instead
// read one at a time, each after the previous one has finished, so the order is the one in
// which they were pressed. One request per chip, at today's pace limit.
// The module knows nothing about pages, the DOM or the SDK: it works on string keys, and
// time is only `now()` (no timers).

/**
 * `read(key, { onWait, onStart, useful })`: reads the page of the key. `onWait(ms)`: the
 * request waits for its turn for `ms`; `onStart()`: it has really started; `useful()`: `false`
 * if the key is no longer needed (the read must not start and resolves with `undefined`).
 * A result of `undefined` or `null` means «not read».
 * `updated()` on every change; `arrived(key, first)` and `failed(key, error, first)`
 * when a read is over (`first`: it was the first of the queue, the one of the big price).
 */
export function createChipQueue({
  read,
  updated = () => {},
  arrived = () => {},
  failed = () => {},
  now = () => performance.now(),
  interval = 5000,
}) {
  /** Keys waiting for their turn (not started yet), in the order they were pressed. */
  const order = [];
  /** The key in progress: `{ key, phase: "waiting" | "reading", end, start, removed }`, or `null`. */
  let current = null;
  let firstKey = null;
  let cleared = false;
  let running = false;

  // A callback that throws (drawing the sheet, say) is logged and does not stop the queue.
  const safely = (fn, ...args) => {
    try {
      fn(...args);
    } catch (e) {
      console.error(e);
    }
  };
  const notify = () => safely(updated);

  const currentActive = () => current !== null && !current.removed;
  const nextActive = () => (currentActive() ? current.key : (order[0] ?? null));

  async function loop() {
    if (running) return;
    running = true;
    try {
      while (!cleared && order.length) {
        const c = (current = { key: order.shift(), phase: "waiting", end: null, start: null, removed: false });
        const alive = () => current === c && !cleared;
        notify();
        let result;
        let error;
        let rejected = false;
        try {
          result = await read(c.key, {
            onWait(ms) {
              if (!alive()) return;
              c.phase = "waiting";
              c.start = null;
              c.end = now() + ms;
              notify();
            },
            onStart() {
              if (!alive()) return;
              c.phase = "reading";
              c.start = now();
              notify();
            },
            useful: () => alive() && !c.removed,
          });
        } catch (e) {
          rejected = true;
          error = e;
        }
        if (cleared) break;
        const wasFirst = firstKey === c.key;
        current = null;
        if (wasFirst) firstKey = rejected || result == null ? nextActive() : null;
        // A key removed by the user no longer shows its error: only a result gets through.
        if (rejected) {
          if (!c.removed) safely(failed, c.key, error, wasFirst);
        } else if (result !== undefined && result !== null) {
          safely(arrived, c.key, wasFirst);
        }
        notify();
      }
    } finally {
      current = null;
      running = false;
    }
  }

  return {
    /** Presses the chip: `true` if it is now in the queue, `false` if it was removed. */
    press(key) {
      if (cleared) return false;
      let queued;
      if (current?.key === key) {
        if (current.removed) {
          current.removed = false;
          if (!order.length) firstKey = key;
          queued = true;
        } else {
          current.removed = true;
          if (firstKey === key) firstKey = nextActive();
          queued = false;
        }
      } else if (order.includes(key)) {
        order.splice(order.indexOf(key), 1);
        if (firstKey === key) firstKey = nextActive();
        queued = false;
      } else {
        if (!currentActive() && !order.length) firstKey = key;
        order.push(key);
        queued = true;
        loop().catch((e) => console.error(e));
      }
      notify();
      return queued;
    },

    /** `"waiting"`, `"reading"` or `null` (not pressed, removed, arrived, failed). */
    state(key) {
      if (current?.key === key) return current.removed ? null : current.phase;
      return order.includes(key) ? "waiting" : null;
    },

    /** Seconds left (rounded up to an integer), or `null` if unknown or already due. */
    seconds(key) {
      let end = null;
      if (current?.key === key) {
        if (!current.removed && current.phase === "waiting") end = current.end;
      } else if (order.includes(key) && current) {
        const base = current.phase === "waiting" ? current.end : current.start;
        // A removed key still waiting is dropped at its turn: the next one takes that turn.
        const skip = current.removed && current.phase === "waiting" ? 0 : 1;
        if (base !== null) end = base + interval * (order.indexOf(key) + skip);
      }
      if (end === null) return null;
      const secs = Math.ceil((end - now()) / 1000);
      return secs > 0 ? secs : null;
    },

    /** The first key of the queue (the one of the big price), or `null`. */
    first: () => firstKey,

    /** The sheet was left: no new reads, and those in flight no longer speak. */
    clear() {
      cleared = true;
      order.length = 0;
      firstKey = null;
      if (current) current.removed = true;
      notify();
    },
  };
}
