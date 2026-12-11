// Aggiornamento dei prezzi della lista. Niente DOM né SDK: riceve da fuori come leggere
// la lista, come scaricare una pagina e come salvare un documento, così si prova con Node.
//
// Si aggiorna per pagina, non per voce: due edizioni dello stesso gioco costano una sola
// richiesta al sito. La lista si rilegge ogni volta che serve, perché tra la richiesta e
// la risposta passano secondi: una voce tolta nel frattempo non deve ricomparire.

import { documentoDesiderio, giocoDaDocumento, leggiProdotto, sceltaDi, tipiDellaVoce } from "./aks.js";

/**
 * Whether a failed request to www stops the round (SPEC 1.2.5, decision 13): any error of the
 * site or the network, except a page that is gone (`soloQuestaPagina`) and the app's own pace
 * (`code: "rate"`).
 */
const stopsRound = (error) => !error?.soloQuestaPagina && error?.code !== "rate";

/**
 * Prices read from the site less than this long ago are not asked again by hand (SPEC 1.2.5,
 * decision 14).
 */
export const JUST_READ_MS = 60_000;

/**
 * - `voci()`: la lista com'è adesso, `[{ id, data }]`;
 * - `scarica(url, { byHand, utile, onQueued, onDepart })`: il testo della pagina, o
 *   `undefined` se al suo turno `utile()` ha detto che non serviva più (`onQueued(promote)` and
 *   `onDepart()` as in coda.js and in `pagina` of app.js);
 * - `salva(id, dati)`: scrive il documento di una voce;
 * - `contesto()`: chi compra in questo momento (vedi aks.js);
 * - `letta(prodotto)`: called for every page read from the site, before its prices are saved
 *   (the skill keeps there the shops it has not seen yet);
 * - `cambiato()`: called when a page of a round is done, so the count on screen moves.
 */
export function creaAggiornatore({ voci, scarica, salva, contesto, letta = async () => {}, cambiato = () => {}, adesso = () => new Date() }) {
  // page → job of the update in progress: `{ promise, text, byHand, departed, promote,
  // departListeners, waiters }` (`byHand`: asked by hand; `departed`: the request has left;
  // `promote`: from the queue; `departListeners`: to call when it leaves; `waiters`: functions
  // `wanted()`, one for each who waits for the page on screen and whether it still does; `text`:
  // the text of the page, `undefined` if the job ends without it, never rejects).
  const lavori = new Map();
  const errori = new Map(); // id della voce → perché l'ultimo aggiornamento non è riuscito
  // Dopo un errore gli aggiornamenti di sfondo si fermano: se il sito non risponde, o ci
  // sta dicendo di rallentare, non si insiste con tutte le altre pagine.
  let fermo = false;
  // The round of «Aggiorna tutto» or of the automatic update: its pages and those done, for
  // «Aggiorno 12 di 90». A round asked while another runs adds its pages to it.
  let giro = null;

  const diPagina = (pagina) => voci().filter((v) => v.data.pagina === pagina);
  const ancoraInLista = (id) => voci().some((v) => v.id === id);

  /** Salva i prezzi di `prodotto` nelle voci di quella pagina che sono ancora in lista. */
  async function registra(pagina, prodotto) {
    const quando = adesso();
    for (const voce of diPagina(pagina)) {
      try {
        const gioco = giocoDaDocumento(voce.data);
        const scelta = sceltaDi(gioco, voce.data.edizione.id, tipiDellaVoce(voce.data));
        const { dati } = documentoDesiderio(gioco, prodotto, scelta, quando, contesto(), voce.data);
        if (!ancoraInLista(voce.id)) continue;
        await salva(voce.id, dati);
        errori.delete(voce.id);
      } catch (errore) {
        errori.set(voce.id, errore.message);
      }
    }
  }

  /** Whether somebody still waits for the page of `job` on screen. */
  const waitedFor = (job) => job.waiters.some((wanted) => wanted());
  const canRefresh = (pagina) => {
    const job = lavori.get(pagina);
    return !job || (!job.byHand && !waitedFor(job) && !job.departed);
  };
  // Every entry of the page has prices that came from the site less than JUST_READ_MS ago: a
  // missing, unreadable or future date does not count.
  const justRead = (pagina) => {
    const entries = diPagina(pagina);
    return entries.length > 0 && entries.every((v) => {
      const age = adesso().getTime() - Date.parse(v.data.aggiornato);
      return age >= 0 && age < JUST_READ_MS;
    });
  };

  /**
   * Aggiorna le voci di una pagina.
   * With `byHand` it is a refresh asked by hand (the row's «Aggiorna» and the swipe): it raises
   * the page if the round has already queued it.
   */
  function aggiornaPagina(pagina, { byHand = false } = {}) {
    const existing = lavori.get(pagina);
    if (existing) {
      if (byHand && existing.promote?.("byHand")) existing.byHand = true;
      return existing.promise;
    }
    const job = { promise: null, text: null, byHand, departed: false, promote: null, departListeners: [], waiters: [] };
    // The class is fixed when the job is born: an error of a page of the round stops the round,
    // even if the page was raised meanwhile.
    const fromRound = !byHand;
    let resolveText;
    job.text = new Promise((fatto) => { resolveText = fatto; });
    job.promise = (async () => {
      try {
        const utile = () => diPagina(pagina).length > 0 && (job.byHand || waitedFor(job) || !fermo);
        let html;
        try {
          html = await scarica(pagina, {
            byHand: job.byHand,
            utile,
            onQueued: (p) => { job.promote = p; },
            onDepart: () => {
              job.departed = true;
              for (const f of job.departListeners.splice(0)) f();
            },
          });
        } catch (errore) {
          // A refresh by hand stops the round only if the request failed (decision 13); what
          // comes after (reading, saving) is not the site's fault.
          if (!fromRound && stopsRound(errore)) fermo = true;
          throw errore;
        }
        resolveText(html);
        if (html !== undefined) {
          const prodotto = leggiProdotto(html);
          // The shops' archive is a side matter: a failure there never stops the prices.
          await letta(prodotto).catch(() => {});
          await registra(pagina, prodotto);
        }
      } catch (errore) {
        // Una pagina che non c'è più riguarda solo quel gioco: le altre voci si aggiornano lo stesso.
        if (fromRound && !errore.soloQuestaPagina) fermo = true;
        for (const voce of diPagina(pagina)) errori.set(voce.id, errore.message);
      } finally {
        resolveText(undefined);
        lavori.delete(pagina);
      }
    })();
    lavori.set(pagina, job);
    return job.promise;
  }

  return {
    registra,
    aggiornaPagina,
    /**
     * A request to www made outside the updater (sheet, chip, search) failed: if it is the
     * site's or the network's fault the round stops, as when a page of the round fails
     * (SPEC 1.2.5, decision 13). Not for a page that is gone, nor for the app's own pace.
     */
    requestFailed(error) {
      if (stopsRound(error)) fermo = true;
    },
    /**
     * The text of a page whose update is queued or on its way, for who needs the same page (the
     * sheet, SPEC 1.2.5 decision 7): a promise of the text, `undefined` if the update ends without
     * it; `null` when no update has the page. The page passes among those the user waits for on
     * screen as long as somebody waits for it (`wanted()`); when nobody does any more it goes back
     * to its class before leaving. `onDepart()`: called when the request leaves (at once if it
     * has already left).
     */
    waitForPage(pagina, { onDepart = null, wanted = () => true } = {}) {
      const job = lavori.get(pagina);
      if (!job) return null;
      job.waiters.push(wanted);
      job.promote?.("user", () => waitedFor(job));
      if (onDepart) {
        if (job.departed) onDepart();
        else job.departListeners.push(onDepart);
      }
      return job.text;
    },
    /**
     * Aggiorna, sullo sfondo, le pagine delle voci date (tutta la lista se non si dice quali),
     * in the order given: the queue keeps it, so the order is fixed when the round starts.
     */
    aggiornaTutte(scelte = voci()) {
      fermo = false;
      const pagine = [...new Set(scelte.map((v) => v.data.pagina))];
      if (!pagine.length) return Promise.resolve([]);
      giro ??= { pagine: new Set(), fatte: new Set() };
      const questo = giro;
      for (const pagina of pagine) questo.pagine.add(pagina);
      return Promise.all(pagine.map((pagina) => aggiornaPagina(pagina).finally(() => {
        questo.fatte.add(pagina);
        if (giro === questo && questo.fatte.size >= questo.pagine.size) giro = null;
        cambiato();
      })));
    },
    /** Where the round is: `{ n, di }` for «Aggiorno 12 di 90» (the page in progress), or `null`. */
    giro: () => (giro ? { n: Math.min(giro.fatte.size + 1, giro.pagine.size), di: giro.pagine.size } : null),
    errore: (id) => errori.get(id),
    inCorso: (pagina) => lavori.has(pagina),
    /**
     * Whether a refresh asked by hand (the row's «Aggiorna», the swipe to the left) would add
     * something for this page: no update has it, or its update still waits in the round. Not when
     * it is asked by hand already, awaited by the user on screen, or on its way (SPEC 1.2.5,
     * decision 5 bis).
     */
    refreshable: canRefresh,
    /**
     * What a refresh by hand of a row asks (SPEC 1.2.5, decisions 5 bis and 14): the pages not just
     * read, when every one of them is refreshable. Else none, and `blocked` says why: `"updated"`
     * (all just read) or `"updating"` (one is already by hand, awaited by the sheet or on its way).
     */
    rowRefresh(pagine) {
      const toAsk = pagine.filter((p) => !justRead(p));
      if (!toAsk.length) return { pages: [], blocked: "updated" };
      if (!toAsk.every(canRefresh)) return { pages: [], blocked: "updating" };
      return { pages: toAsk, blocked: null };
    },
    occupato: () => lavori.size > 0,
    /** Whether the background updates stopped after an error (the covers stop with them). */
    stopped: () => fermo,
  };
}
