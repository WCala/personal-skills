// Gesture recognition for list rows: tap, hold and swipe. No DOM, no timers,
// no clock: time arrives in the arguments. The state is a plain object and is
// never mutated: every step returns a new one.

export const TOCCO_MS = 400; // tap: finger up within this and under SOGLIA_PX
export const SOGLIA_PX = 10; // movement that decides the direction
export const RAPPORTO = 1.5; // horizontal at least this many times the vertical to be a swipe

// What follows an animation (the list drawn again, a row back in place) starts at its end or at
// its duration plus this margin, the first of the two: an animation that never ends (a window
// not drawn, an app gone to the background) holds nothing.
export const MARGINE_MS = 50;

/**
 * Resolves when `fine` settles (an animation's `finished`; a cancelled one rejects, and that is
 * an end too) or when `tempo` resolves, the first of the two; at once without an animation.
 */
export function entro(fine, tempo) {
  if (!fine) return Promise.resolve();
  return Promise.race([Promise.resolve(fine).catch(() => {}), tempo]);
}

export function margine(larghezza) {
  return Math.min(0.4 * larghezza, 160);
}

export function inizia({ puntatore, bersaglio, x, y, t, larghezza, swipe, aggiornabile }) {
  const titolo = puntatore === "touch" && bersaglio === "titolo";
  const stato = {
    nome: "premuto",
    puntatore,
    bersaglio,
    x0: x,
    y0: y,
    t0: t,
    larghezza,
    swipe,
    aggiornabile,
    dx: 0,
    titolo, // the title was started by this gesture
    lato: null, // "togli" | "aggiorna" | null
    oltre: false, // past the margin
  };
  return { stato, azioni: titolo ? [{ tipo: "scorri-titolo" }] : [] };
}

export function passo(gesto, fatto) {
  const tabella = TRANSIZIONI[gesto.nome];
  const gestore = tabella && tabella[fatto.tipo];
  return gestore ? gestore(gesto, fatto) : { stato: gesto, azioni: [] };
}

const ferma = (gesto) => (gesto.titolo ? [{ tipo: "ferma-titolo" }] : []);

function lunga(gesto, t) {
  return gesto.puntatore === "touch" && t - gesto.t0 >= TOCCO_MS;
}

// Updates dx, side and margin flag; returns the new state and the actions
// to follow the finger ("segui" and, when it changes, "oltre").
function segui(gesto, x) {
  const dx = x - gesto.x0;
  const limitato = Math.max(-gesto.larghezza, Math.min(gesto.larghezza, dx));
  const oltre = Math.abs(dx) >= margine(gesto.larghezza);
  const lato = dx > 0 ? "togli" : dx < 0 ? "aggiorna" : gesto.lato;
  const azioni = [{ tipo: "segui", dx: limitato }];
  if (oltre !== gesto.oltre || (oltre && lato !== gesto.lato)) {
    azioni.push({
      tipo: "oltre",
      lato,
      valore: oltre,
      bloccato: lato === "aggiorna" && !gesto.aggiornabile,
    });
  }
  return { stato: { ...gesto, dx, lato, oltre }, azioni };
}

// Movement while pressed or held: swipe, lost, or still undecided.
function muoviIniziale(gesto, { x, y }) {
  const dx = x - gesto.x0;
  const dy = y - gesto.y0;
  if (Math.abs(dx) >= SOGLIA_PX && Math.abs(dx) >= RAPPORTO * Math.abs(dy) && gesto.swipe) {
    const nuovo = segui({ ...gesto, nome: "swipe" }, x);
    return {
      stato: nuovo.stato,
      azioni: [...ferma(gesto), { tipo: "inizia-swipe" }, ...nuovo.azioni],
    };
  }
  if (Math.max(Math.abs(dx), Math.abs(dy)) >= SOGLIA_PX) {
    return { stato: { ...gesto, nome: "perso" }, azioni: ferma(gesto) };
  }
  return { stato: gesto, azioni: [] };
}

// After a hold only a swipe changes anything: vertical scrolling does not stop the title.
function muoviPresa(gesto, fatto) {
  const r = muoviIniziale(gesto, fatto);
  return r.stato.nome === "perso" ? { stato: gesto, azioni: [] } : r;
}

function rilascioPresa(gesto) {
  return { stato: { ...gesto, nome: "finito" }, azioni: [{ tipo: "niente-clic" }] };
}

function suPremuto(gesto, fatto) {
  if (gesto.puntatore === "mouse") {
    return { stato: { ...gesto, nome: "finito" }, azioni: [{ tipo: "tocco" }] };
  }
  if (lunga(gesto, fatto.t)) return rilascioPresa(gesto);
  return { stato: { ...gesto, nome: "finito" }, azioni: [...ferma(gesto), { tipo: "tocco" }] };
}

function suSwipe(gesto, fatto) {
  const dx = fatto.x - gesto.x0;
  const oltre = Math.abs(dx) >= margine(gesto.larghezza);
  let azione = { tipo: "torna" };
  if (oltre && dx > 0) azione = { tipo: "togli" };
  else if (oltre && dx < 0 && gesto.aggiornabile) azione = { tipo: "aggiorna" };
  return { stato: { ...gesto, nome: "finito" }, azioni: [{ tipo: "niente-clic" }, azione] };
}

const finisce = (azioni) => (gesto) => ({ stato: { ...gesto, nome: "finito" }, azioni });

// One table per state: new states or targets add entries, not branches.
const TRANSIZIONI = {
  premuto: {
    muovi: muoviIniziale,
    su: suPremuto,
    tempo: (gesto, fatto) =>
      lunga(gesto, fatto.t)
        ? { stato: { ...gesto, nome: "presa" }, azioni: [] }
        : { stato: gesto, azioni: [] },
    annulla: (gesto) => ({ stato: { ...gesto, nome: "perso" }, azioni: ferma(gesto) }),
  },
  presa: {
    muovi: muoviPresa,
    su: rilascioPresa,
    annulla: finisce([]),
  },
  swipe: {
    muovi: (gesto, fatto) => segui(gesto, fatto.x),
    su: suSwipe,
    annulla: finisce([{ tipo: "torna" }]),
  },
  perso: {
    su: finisce([]),
  },
  finito: {},
};
