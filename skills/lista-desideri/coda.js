// Coda delle richieste verso il sito: una alla volta e mai due a meno di
// `intervallo` millisecondi (il sito chiede 5 secondi tra una richiesta e l'altra).
// Requests that start by themselves (no `priorita`: the price refresh, the covers) leave at
// least `automaticInterval` plus a random wait up to `jitter` instead: the site blocks the home
// network, and phone and PC each count only their own requests.

const pausa = (ms) => new Promise((fatto) => setTimeout(fatto, ms));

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
  const inAttesa = [];
  let attiva = false;
  // Until the app says when this device last asked the site (`ultimaFa`), the count starts
  // at the opening: without it the first request waits a whole interval.
  let ultimaPartenza = adesso();
  let pronta = null;
  // Wakes the wait in progress: a request of the user does not wait the long turn of an
  // automatic one (the queue computes the turn again and lets the head go).
  let wake = null;
  const waitOrWake = (ms) =>
    new Promise((done) => {
      wake = done;
      Promise.resolve(attendi(ms)).then(done, done);
    });

  /** Once: the start of the last request, from the app's answer when it is a valid age. */
  async function leggiUltima() {
    try {
      const ms = await ultimaFa();
      if (typeof ms === "number" && Number.isFinite(ms) && ms >= 0) ultimaPartenza = adesso() - ms;
    } catch {
      // No answer: the whole interval, as without the app's clock.
    }
  }

  /** Toglie dalla testa della coda le richieste che non servono più: non consumano il turno. */
  function scartaInutili() {
    while (inAttesa.length && inAttesa[0].utile && !inAttesa[0].utile()) inAttesa.shift().riuscita(undefined);
  }

  async function avanza() {
    if (attiva) return;
    attiva = true;
    try {
      if (ultimaFa) await (pronta ??= leggiUltima());
      for (scartaInutili(); inAttesa.length; scartaInutili()) {
        // The random wait is drawn once per request, even if another one goes ahead of it.
        const head = inAttesa[0];
        head.gap ??= head.automatic ? automaticInterval + random() * jitter : intervallo;
        const manca = ultimaPartenza + head.gap - adesso();
        if (manca > 0) {
          await waitOrWake(manca);
          wake = null;
          // Dopo l'attesa si sceglie di nuovo: una richiesta dell'utente arrivata nel
          // frattempo passa davanti, una diventata inutile viene scartata.
          continue;
        }
        const { lavoro, riuscita, fallita } = inAttesa.shift();
        ultimaPartenza = adesso();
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
     * How long a request of the user queued now would wait for its turn, in milliseconds:
     * what the countdown shows. The request before it may still be on its way: then the
     * wait is longer than this, by nobody knows how much.
     */
    async userWait() {
      if (ultimaFa) await (pronta ??= leggiUltima());
      return Math.max(0, ultimaPartenza + intervallo - adesso());
    },
    /**
     * Esegue `lavoro` quando è il suo turno. Con `priorita` passa davanti a chi aspetta
     * (tra due richieste con priorità, prima l'ultima arrivata). A request with `priorita` is
     * the user's and waits `intervallo`; one without is automatic and waits longer (above). Se al suo turno `utile()`
     * dice di no, il lavoro non parte e la promessa si risolve con `undefined`.
     */
    accoda(lavoro, { priorita = false, utile = null } = {}) {
      return new Promise((riuscita, fallita) => {
        const voce = { lavoro, riuscita, fallita, utile, automatic: !priorita };
        if (priorita) {
          inAttesa.unshift(voce);
          wake?.();
        } else inAttesa.push(voce);
        avanza();
      });
    },
  };
}

/**
 * A refusal of the app's pace (`code: "rate"`, app 0.1.3: the site's turn is too far away)
 * said with what to do; any other error unchanged. Without `countdown` (an automatic request,
 * whose message stays on a row) it says no number of seconds, which would go stale.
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
