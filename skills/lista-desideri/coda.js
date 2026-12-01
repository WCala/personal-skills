// Coda delle richieste verso il sito: una alla volta e mai due a meno di
// `intervallo` millisecondi (il sito chiede 5 secondi tra una richiesta e l'altra).
// Le richieste che partono da sole (senza `priorita`: l'aggiornamento dei prezzi, le
// copertine) lasciano invece almeno `intervalloAutomatico` più un'attesa a caso fino a
// `casuale`: il sito blocca la rete di casa, e telefono e PC contano ciascuno per sé.

const pausa = (ms) => new Promise((fatto) => setTimeout(fatto, ms));

/**
 * `ultimaFa`: how many milliseconds ago this device made its last request to the site
 * (personal.net.sinceLastFetch). Asked once, before the first request; without it, or
 * with an answer that is not a valid age, the first request waits a whole interval.
 */
export function creaCoda({
  intervallo = 5000,
  intervalloAutomatico = 10_000,
  casuale = 3000,
  caso = Math.random,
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
  // Sveglia l'attesa in corso: una richiesta dell'utente non aspetta il turno lungo di
  // un'automatica (la coda ricalcola il turno e lascia passare chi è in testa).
  let sveglia = null;
  const aspetta = (ms) =>
    new Promise((fatto) => {
      sveglia = fatto;
      Promise.resolve(attendi(ms)).then(fatto, fatto);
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
        // L'attesa a caso si sceglie una volta per richiesta, anche se ne passa una davanti.
        const prima = inAttesa[0];
        prima.distanza ??= prima.automatica ? intervalloAutomatico + caso() * casuale : intervallo;
        const manca = ultimaPartenza + prima.distanza - adesso();
        if (manca > 0) {
          await aspetta(manca);
          sveglia = null;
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
     * Esegue `lavoro` quando è il suo turno. Con `priorita` (una richiesta dell'utente) passa
     * davanti a chi aspetta (tra due richieste con priorità, prima l'ultima arrivata) e
     * aspetta `intervallo`; senza, è automatica e aspetta di più (vedi sopra). Se al suo turno `utile()`
     * dice di no, il lavoro non parte e la promessa si risolve con `undefined`.
     */
    accoda(lavoro, { priorita = false, utile = null } = {}) {
      return new Promise((riuscita, fallita) => {
        const voce = { lavoro, riuscita, fallita, utile, automatica: !priorita };
        if (priorita) {
          inAttesa.unshift(voce);
          sveglia?.();
        } else inAttesa.push(voce);
        avanza();
      });
    },
  };
}

/**
 * A refusal of the app's pace (`code: "rate"`, app 0.1.3: the site's turn is too far away)
 * said with what to do; any other error unchanged.
 */
export function explainPace(error) {
  if (error?.code !== "rate") return error;
  const seconds = Math.max(1, Math.ceil((Number(error.retryAfterMs) || 0) / 1000));
  const text = `Il sito chiede di aspettare: riprova fra ${seconds} ${seconds === 1 ? "secondo" : "secondi"}.`;
  return Object.assign(new Error(text), { code: "rate", retryAfterMs: error.retryAfterMs });
}
