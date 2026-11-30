// Coda delle richieste verso il sito: una alla volta e mai due a meno di
// `intervallo` millisecondi (il sito chiede 5 secondi tra una richiesta e l'altra).

const pausa = (ms) => new Promise((fatto) => setTimeout(fatto, ms));

/**
 * `ultimaFa`: how many milliseconds ago this device made its last request to the site
 * (personal.net.sinceLastFetch). Asked once, before the first request; without it, or
 * with an answer that is not a valid age, the first request waits a whole interval.
 */
export function creaCoda({ intervallo = 5000, adesso = () => performance.now(), attendi = pausa, ultimaFa = null } = {}) {
  const inAttesa = [];
  let attiva = false;
  // Until the app says when this device last asked the site (`ultimaFa`), the count starts
  // at the opening: without it the first request waits a whole interval.
  let ultimaPartenza = adesso();
  let pronta = null;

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
        const manca = ultimaPartenza + intervallo - adesso();
        if (manca > 0) {
          await attendi(manca);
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
     * Esegue `lavoro` quando è il suo turno. Con `priorita` passa davanti a chi aspetta
     * (tra due richieste con priorità, prima l'ultima arrivata). Se al suo turno `utile()`
     * dice di no, il lavoro non parte e la promessa si risolve con `undefined`.
     */
    accoda(lavoro, { priorita = false, utile = null } = {}) {
      return new Promise((riuscita, fallita) => {
        const voce = { lavoro, riuscita, fallita, utile };
        if (priorita) inAttesa.unshift(voce);
        else inAttesa.push(voce);
        avanza();
      });
    },
  };
}
