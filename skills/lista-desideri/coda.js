// Coda delle richieste verso il sito: una alla volta e mai due a meno di
// `intervallo` millisecondi (il sito chiede 5 secondi tra una richiesta e l'altra).
// Three classes, in this order: the user's (`priorita`: pages the user waits for on screen,
// `intervallo`), the ones asked by hand (`byHand`: a price refresh of one row) and the automatic
// ones (the price refresh round, the covers). The last two leave at least `automaticInterval`
// plus a random wait up to `jitter`: the site blocks the home network, and phone and PC each
// count only their own requests. A waiting request can be promoted to a higher class (`promote`).

const pausa = (ms) => new Promise((fatto) => setTimeout(fatto, ms));

// The classes from the lowest to the highest: a request is promoted upwards; one held by `keep`
// goes back down to the class it came from.
const RANK = { automatic: 0, byHand: 1, user: 2 };

/**
 * `ultimaFa`: how many milliseconds ago this device made its last request to the site
 * (personal.net.sinceLastFetch). Asked once, before the first request; without it, or
 * with an answer that is not a valid age, the first request waits a whole interval.
 */
export function creaCoda({
  intervallo = 5000,
  automaticInterval = 10_000,
  jitter = 3000,
  random = Math.random,
  adesso = () => performance.now(),
  attendi = pausa,
  ultimaFa = null,
} = {}) {
  // One array per class: the head is the first of the user's, else of the by-hand, else automatic.
  const queues = { user: [], byHand: [], automatic: [] };
  const firstWaiting = () => queues.user[0] ?? queues.byHand[0] ?? queues.automatic[0];
  /** Takes the head out of its own array. */
  const takeHead = () => {
    const head = firstWaiting();
    queues[head.kind].shift();
    return head;
  };
  /**
   * Puts a request in its class: the user's last asked goes first, the others in order of
   * arrival.
   */
  const insert = (voce) => {
    if (voce.kind === "user") {
      voce.gap = undefined;
      queues.user.unshift(voce);
    } else queues[voce.kind].push(voce);
  };
  let attiva = false;
  // Until the app says when this device last asked the site (`ultimaFa`), the count starts
  // at the opening: without it the first request waits a whole interval.
  let ultimaPartenza = adesso();
  // Whether `ultimaPartenza` is a real start (a departure, the app's answer or a noted
  // request) and not the guess of the opening: a real one is never moved back by a later one.
  let reale = false;
  let pronta = null;
  // Wakes the wait in progress: a request of the user does not wait the long turn of an
  // automatic one (the queue computes the turn again and lets the head go).
  let wake = null;
  const waitOrWake = (ms) =>
    new Promise((done) => {
      wake = done;
      Promise.resolve(attendi(ms)).then(done, done);
    });

  /** Takes `start` as the last start if it is later than a real one; the guess of the opening always yields. */
  function segna(start) {
    if (!reale || start > ultimaPartenza) ultimaPartenza = start;
    reale = true;
  }

  /** Once: the start of the last request, from the app's answer when it is a valid age. */
  async function leggiUltima() {
    try {
      const ms = await ultimaFa();
      if (typeof ms === "number" && Number.isFinite(ms) && ms >= 0) segna(adesso() - ms);
    } catch {
      // No answer: the whole interval, as without the app's clock.
    }
  }

  /** Toglie dalla testa della coda le richieste che non servono più: non consumano il turno. */
  function scartaInutili() {
    for (let head = firstWaiting(); head?.utile && !head.utile(); head = firstWaiting()) takeHead().riuscita(undefined);
  }

  async function avanza() {
    if (attiva) return;
    attiva = true;
    try {
      if (ultimaFa) await (pronta ??= leggiUltima());
      for (scartaInutili(); firstWaiting(); scartaInutili()) {
        const head = firstWaiting();
        // A request held by `keep` goes back to its class when the condition no longer holds.
        if (head.keep && !head.keep()) {
          queues.user.shift();
          head.kind = head.fallback;
          head.keep = null;
          head.fallback = null;
          head.gap = undefined;
          queues[head.kind].unshift(head);
          continue;
        }
        // The random wait is drawn once per request, even if another one goes ahead of it.
        head.gap ??= head.kind === "user" ? intervallo : automaticInterval + random() * jitter;
        const manca = ultimaPartenza + head.gap - adesso();
        if (manca > 0) {
          await waitOrWake(manca);
          wake = null;
          // Dopo l'attesa si sceglie di nuovo: una richiesta dell'utente arrivata nel
          // frattempo passa davanti, una diventata inutile viene scartata.
          continue;
        }
        const { lavoro, riuscita, fallita } = takeHead();
        ultimaPartenza = adesso();
        reale = true;
        try {
          riuscita(await lavoro());
        } catch (errore) {
          fallita(errore);
        }
      }
    } finally {
      attiva = false;
    }
  }

  return {
    /**
     * A request made outside the queue `ago` milliseconds ago (opening the site, which the
     * app's pace counts): the user's wait and the turns count from it, if it is later than
     * the queue's last start. An age that is not valid changes nothing.
     */
    noteRequest(ago) {
      if (typeof ago === "number" && Number.isFinite(ago) && ago >= 0) segna(adesso() - ago);
    },
    /**
     * How long a request of the user queued now would wait for its turn, in milliseconds:
     * what the countdown shows. The request before it may still be on its way: then the
     * wait is longer than this, by nobody knows how much.
     */
    async userWait() {
      if (ultimaFa) await (pronta ??= leggiUltima());
      return Math.max(0, ultimaPartenza + intervallo - adesso());
    },
    /**
     * Esegue `lavoro` quando è il suo turno. Three classes: with `priorita` it is the user's
     * (waits `intervallo`, goes ahead of everything; between two of them the last one goes
     * first, and `priorita` wins over `byHand`); with `byHand` it waits like an automatic one
     * but goes ahead of the automatic ones, in order of arrival; otherwise it is automatic.
     * Se al suo turno `utile()` dice di no, il lavoro non parte e la promessa si risolve con
     * `undefined`. If `onQueued` is given it is called at once with `promote(kind, keep)`: while
     * the request waits, `"byHand"` moves an automatic one behind the by-hand ones, `"user"` moves
     * an automatic or by-hand one ahead of all, with the wait of the user's. It returns `true`
     * if it moved the request, `false` otherwise (already started or dropped, already in that
     * class or a higher one, unknown kind). With `"user"` and a `keep` function the request is
     * held there only while `keep()` is true: just before it would leave, if `keep()` is false it
     * goes back to the head of the class it came from, with that class's wait. A held request
     * asked `"byHand"` stays among the user's, and goes back as a by-hand one if it came from
     * a lower class (`true` then).
     */
    accoda(lavoro, { priorita = false, byHand = false, utile = null, onQueued = null } = {}) {
      return new Promise((riuscita, fallita) => {
        const voce = { lavoro, riuscita, fallita, utile, kind: priorita ? "user" : byHand ? "byHand" : "automatic" };
        insert(voce);
        if (voce.kind !== "automatic") wake?.();
        onQueued?.((kind, keep = null) => {
          const from = queues[voce.kind];
          const index = from.indexOf(voce);
          if (index < 0 || !Object.hasOwn(RANK, kind)) return false;
          if (voce.keep && kind === "byHand") {
            if (RANK[voce.fallback] >= RANK.byHand) return false;
            voce.fallback = "byHand";
            return true;
          }
          if (RANK[kind] <= RANK[voce.kind]) return false;
          from.splice(index, 1);
          if (kind === "user" && keep) {
            voce.fallback = voce.kind;
            voce.keep = keep;
          }
          voce.kind = kind;
          insert(voce);
          wake?.();
          return true;
        });
        avanza();
      });
    },
  };
}

/**
 * A refusal of the app's pace (`code: "rate"`, app 0.1.3: the site's turn is too far away)
 * said with what to do; any other error unchanged. Without `countdown` (a price refresh,
 * automatic or asked by hand, whose message stays on a row) it says no number of seconds,
 * which would go stale.
 */
export function explainPace(error, { countdown = true } = {}) {
  if (error?.code !== "rate") return error;
  const seconds = Math.max(1, Math.ceil((Number(error.retryAfterMs) || 0) / 1000));
  const text = countdown
    ? `Il sito chiede di aspettare: riprova fra ${seconds} ${seconds === 1 ? "secondo" : "secondi"}.`
    : "Il sito chiede di aspettare: si riprova più tardi.";
  return Object.assign(new Error(text), { code: "rate", retryAfterMs: error.retryAfterMs });
}

/** The visible line of the countdown: «Apro Elden Ring tra 3 s…», and «Apro Elden Ring…» at zero. */
export function countdownText(title, ms) {
  const seconds = Math.ceil(ms / 1000);
  return seconds > 0 ? `Apro ${title} tra ${seconds} s…` : `Apro ${title}…`;
}

/**
 * Runs a request of the user. If the app's pace refuses it (`code: "rate"`, the turn is too
 * far away) it says for how long (`onWait(ms)`: the countdown starts again from there),
 * waits and tries once more, unless the user has meanwhile chosen something else (`still()`
 * false: `undefined`). A second refusal, or any other error, goes to who asked.
 */
export async function retryOnPace(work, { onWait = () => {}, wait = pausa, still = () => true } = {}) {
  try {
    return await work();
  } catch (error) {
    const ms = Number(error?.retryAfterMs);
    if (error?.code !== "rate" || !Number.isFinite(ms) || ms <= 0) throw error;
    onWait(ms);
    await wait(ms);
    return still() ? work() : undefined;
  }
}
