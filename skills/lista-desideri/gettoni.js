// Coda dei gettoni «Altre piattaforme» della scheda di un gioco. La coda delle richieste
// (`coda.js`) fa passare per prima l'ultima richiesta con priorità: qui invece i gettoni si
// leggono uno alla volta, ciascuno dopo che il precedente è finito, così l'ordine è quello in
// cui sono stati premuti. Una richiesta per gettone, al ritmo del freno di oggi.
// Il modulo non sa nulla di pagine, DOM o SDK: lavora su chiavi stringa, e il tempo è solo
// `adesso()` (nessun timer).

/**
 * `leggi(key, { onWait, onStart, utile })`: legge la pagina della chiave. `onWait(ms)`: la
 * richiesta aspetta il suo turno per `ms`; `onStart()`: è partita davvero; `utile()`: `false`
 * se la chiave non serve più (la lettura non deve partire e si risolve con `undefined`).
 * Un risultato `undefined` o `null` vuol dire «non letta».
 * `aggiornato()` a ogni cambiamento; `arrivato(key, primo)` e `fallito(key, errore, primo)`
 * a lettura finita (`primo`: era il primo della coda, quello del prezzo grande).
 */
export function creaGettoni({
  leggi,
  aggiornato = () => {},
  arrivato = () => {},
  fallito = () => {},
  adesso = () => performance.now(),
  intervallo = 5000,
}) {
  /** Chiavi in attesa del loro turno (non ancora partite), nell'ordine in cui sono state premute. */
  const ordine = [];
  /** La chiave in corso: `{ key, fase: "attesa" | "lettura", fine, inizio, tolto }`, o `null`. */
  let corrente = null;
  let primoKey = null;
  let svuotata = false;
  let attivo = false;

  // A callback that throws (drawing the sheet, say) is logged and does not stop the queue.
  const safely = (fn, ...args) => {
    try {
      fn(...args);
    } catch (e) {
      console.error(e);
    }
  };
  const updated = () => safely(aggiornato);

  const correnteAttiva = () => corrente !== null && !corrente.tolto;
  const prossimaAttiva = () => (correnteAttiva() ? corrente.key : (ordine[0] ?? null));

  async function ciclo() {
    if (attivo) return;
    attivo = true;
    try {
      while (!svuotata && ordine.length) {
        const c = (corrente = { key: ordine.shift(), fase: "attesa", fine: null, inizio: null, tolto: false });
        const vivo = () => corrente === c && !svuotata;
        updated();
        let risultato;
        let errore;
        let rifiutata = false;
        try {
          risultato = await leggi(c.key, {
            onWait(ms) {
              if (!vivo()) return;
              c.fase = "attesa";
              c.inizio = null;
              c.fine = adesso() + ms;
              updated();
            },
            onStart() {
              if (!vivo()) return;
              c.fase = "lettura";
              c.inizio = adesso();
              updated();
            },
            utile: () => vivo() && !c.tolto,
          });
        } catch (e) {
          rifiutata = true;
          errore = e;
        }
        if (svuotata) break;
        const primo = primoKey === c.key;
        corrente = null;
        if (primo) primoKey = rifiutata || risultato == null ? prossimaAttiva() : null;
        // Una chiave tolta dall'utente non mostra più il suo errore: arriva solo un risultato.
        if (rifiutata) {
          if (!c.tolto) safely(fallito, c.key, errore, primo);
        } else if (risultato !== undefined && risultato !== null) {
          safely(arrivato, c.key, primo);
        }
        updated();
      }
    } finally {
      corrente = null;
      attivo = false;
    }
  }

  return {
    /** Preme il gettone: `true` se ora è in coda, `false` se l'ha tolta. */
    premi(key) {
      if (svuotata) return false;
      let inCoda;
      if (corrente?.key === key) {
        if (corrente.tolto) {
          corrente.tolto = false;
          if (!ordine.length) primoKey = key;
          inCoda = true;
        } else {
          corrente.tolto = true;
          if (primoKey === key) primoKey = prossimaAttiva();
          inCoda = false;
        }
      } else if (ordine.includes(key)) {
        ordine.splice(ordine.indexOf(key), 1);
        if (primoKey === key) primoKey = prossimaAttiva();
        inCoda = false;
      } else {
        if (!correnteAttiva() && !ordine.length) primoKey = key;
        ordine.push(key);
        inCoda = true;
        ciclo().catch((e) => console.error(e));
      }
      updated();
      return inCoda;
    },

    /** `"attesa"`, `"lettura"` o `null` (non premuta, tolta, arrivata, fallita). */
    stato(key) {
      if (corrente?.key === key) return corrente.tolto ? null : corrente.fase;
      return ordine.includes(key) ? "attesa" : null;
    },

    /** Secondi che mancano (intero per eccesso), o `null` se non si sa o è già l'ora. */
    secondi(key) {
      let fine = null;
      if (corrente?.key === key) {
        if (!corrente.tolto && corrente.fase === "attesa") fine = corrente.fine;
      } else if (ordine.includes(key) && corrente) {
        const base = corrente.fase === "attesa" ? corrente.fine : corrente.inizio;
        // A removed key still waiting is dropped at its turn: the next one takes that turn.
        const salto = corrente.tolto && corrente.fase === "attesa" ? 0 : 1;
        if (base !== null) fine = base + intervallo * (ordine.indexOf(key) + salto);
      }
      if (fine === null) return null;
      const secondi = Math.ceil((fine - adesso()) / 1000);
      return secondi > 0 ? secondi : null;
    },

    /** La chiave prima della coda (quella del prezzo grande), o `null`. */
    primo: () => primoKey,

    /** La scheda è stata lasciata: nessuna nuova lettura, e quelle in volo non parlano più. */
    svuota() {
      svuotata = true;
      ordine.length = 0;
      primoKey = null;
      if (corrente) corrente.tolto = true;
      updated();
    },
  };
}
