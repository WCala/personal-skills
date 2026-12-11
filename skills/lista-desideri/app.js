// L'interfaccia della skill: tre viste (la lista, i risultati di una ricerca, la scheda di
// un gioco) dentro #vista. La lettura del sito e le regole sui prezzi stanno in aks.js, le
// regioni in regioni.js, i tipi di offerta in tipi.js, i negozi in negozi.js, gli avvisi in
// avvisi.js, «Conviene» in occasioni.js, il ritmo delle richieste in coda.js, l'aggiornamento
// dei prezzi in aggiorna.js, ciò che la scheda mostra subito dal documento salvato in saved.js,
// the platforms of a game in piattaforme.js, search, filters and order of the list in ordine.js.

import { creaAggiornatore } from "./aggiorna.js";
import { SECONDI, bottone as testoBottone, pausa, resta, riprendi, rimetti, rimozione as nuovaRimozione, scaduta, secondi, testi, togli } from "./annulla.js";
import { backStep } from "./back.js";
import {
  altriPrezzi, daAggiornare, documentoDesiderio, edizionePredefinita, giocoDaDocumento, inArrivo,
  cdnImage, immagineFidata, leggiProdotto, leggiRicerca, linkOfferta, migliorOfferta, paginaDelSito, prezziPreferiti, prezzoUfficiale,
  riallineata, mergeResults, readMoreResults, risparmio, sceltaDi, seguite, SITO, tipiDellaVoce, urlRicerca,
} from "./aks.js";
import { percorsoAggiunta } from "./avvisi.js";
import { countdownText, creaCoda, explainPace, retryOnPace } from "./coda.js";
import { mixColors, textOn } from "./contrasto.js";
import { inizia, passo, TOCCO_MS, entro, MARGINE_MS, ARCHIVIO_MS, idleLimit } from "./gesti.js";
import { choose, counted, isChosen, listCost, priced } from "./costo.js";
import { coverKey, createCovers, createSearchCovers, sheetCover, sheetCoverStep, shrink, validCover } from "./copertine.js";
import { editionLines, listEdition } from "./edizioni.js";
import { euro, joinWords, prezzoTesto } from "./formato.js";
import { createChipQueue } from "./gettoni.js";
import { avoided, counts, ignored, isLabel, isShopId, MAX_SHOPS, newShops, officialId, preferred, shopOptions, STARTING_SHOPS } from "./negozi.js";
import { occasione, sogliaInCentesimi, testoOccasione } from "./occasioni.js";
import { blocks, cleanOrder, filterOptions, lowest, ORDERS, roundOrder, shownBlocks } from "./ordine.js";
import { addedFirst, editionFor, findGroup, groupOf, inGroup, pageKey, readPlatforms, readProductId, platformName, shortName, shortNames } from "./piattaforme.js";
import { etichettaStato, isDisc, linguaOfferta, nelPaese, STATI, statoOfferta } from "./regioni.js";
import { savedSheet, staleLabel } from "./saved.js";
import { defaultTypes, FILTERS, onlyType, sameTypes, typesLabel, typesWithOffers } from "./tipi.js";
import { titleLayout } from "./titolo.js";

// ---- Piccoli attrezzi -------------------------------------------------------

const $ = (id) => document.getElementById(id);

/** Crea un elemento. I testi che arrivano dal sito passano sempre da `textContent`. */
function el(tag, proprieta = {}, ...figli) {
  const nodo = Object.assign(document.createElement(tag), proprieta);
  nodo.append(...figli);
  return nodo;
}

const SVG = "http://www.w3.org/2000/svg";
/** The seal of the deal: a star with a negative percent sign, drawn here (Cala, 09/12/2026). */
const SIGILLO = "M12 0L13.63 1.73L15.71 0.59L16.72 2.73L19.05 2.29L19.35 4.65L21.71 4.95L21.27 7.28L23.41 8.29L22.27 10.37L24 12L22.27 13.63L23.41 15.71L21.27 16.72L21.71 19.05L19.35 19.35L19.05 21.71L16.72 21.27L15.71 23.41L13.63 22.27L12 24L10.37 22.27L8.29 23.41L7.28 21.27L4.95 21.71L4.65 19.35L2.29 19.05L2.73 16.72L0.59 15.71L1.73 13.63L0 12L1.73 10.37L0.59 8.29L2.73 7.28L2.29 4.95L4.65 4.65L4.95 2.29L7.28 2.73L8.29 0.59L10.37 1.73ZM5.70 8.4a2.7 2.7 0 1 0 5.40 0a2.7 2.7 0 1 0 -5.40 0ZM7.15 8.4a1.25 1.25 0 1 0 2.50 0a1.25 1.25 0 1 0 -2.50 0ZM12.90 15.6a2.7 2.7 0 1 0 5.40 0a2.7 2.7 0 1 0 -5.40 0ZM14.35 15.6a1.25 1.25 0 1 0 2.50 0a1.25 1.25 0 1 0 -2.50 0ZM7.37 15.29L15.29 7.37L16.63 8.71L8.71 16.63Z";

/**
 * The seal that says a shop is worth it, right after its name in the list (Cala, 09/12/2026),
 * in the app's colour. Readers do not see it: they hear «conviene» after the name.
 */
function sigillo(negozio) {
  // The name and the seal on the same line: the seal never wraps alone under it.
  return el("span", { className: "insieme" }, negozio, SIGILLO_SVG.cloneNode(true), el("span", { className: "solo-lettori", textContent: ", conviene" }));
}

/** The seal's drawing, built once: every row takes a copy. */
const SIGILLO_SVG = (() => {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "sigillo");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("fill", "currentColor");
  path.setAttribute("fill-rule", "evenodd");
  path.setAttribute("d", SIGILLO);
  svg.append(path);
  return svg;
})();

/** «In arrivo», next to a price or among the labels under it: the game is not out yet (Cala, 09/12/2026). */
const labelArrivo = () => el("em", { className: "etichetta arrivo", textContent: "In arrivo" });

/** Un bottone. `fuoco` è il nome con cui ritrovarlo dopo un ridisegno (vedi `conIlFuoco`). */
function bottone(classe, testo, alClic, { fuoco = "", etichetta = "" } = {}) {
  const nodo = el("button", { type: "button", className: classe, textContent: testo });
  if (fuoco) nodo.dataset.fuoco = fuoco;
  if (etichetta) nodo.setAttribute("aria-label", etichetta);
  nodo.addEventListener("click", alClic);
  return nodo;
}

// I nomi del sito sono in inglese: qui quelli che mostriamo. Per gli altri resta il nome del sito.
const NOMI = {
  game: "Gioco", dlc: "DLC", account: "Account", software: "Software", prepaids: "Ricarica",
  action: "Azione", adventure: "Avventura", casual: "Casual", rpg: "Gioco di ruolo", racing: "Corse",
  simulation: "Simulazione", sports: "Sport", strategy: "Strategia",
  singleplayer: "Giocatore singolo", multiplayer: "Multigiocatore", co_op: "Cooperativo",
  online_co_op: "Cooperativo online", local_co_op: "Cooperativo in locale", co_op_campaign: "Campagna cooperativa",
  local_multiplayer: "Multigiocatore in locale", massively_multiplayer: "Multigiocatore di massa",
  asynchronous_multiplayer: "Multigiocatore asincrono", "4_player_local": "4 giocatori in locale",
};
const nome = (voce) => (Object.hasOwn(NOMI, voce.id) ? NOMI[voce.id] : platformName(voce));

// I filtri del sito, finché una ricerca non porta l'elenco aggiornato.
const voci = (...ids) => ids.map((id) => ({ id, nome: id }));
const FILTRI_INIZIALI = {
  // The names shown come from the id (`nome`, platformName).
  piattaforme: voci("pc", "playstation-5", "playstation-4", "xbox-series-x", "xbox-one", "switch-2", "switch"),
  tipi: voci("game", "dlc", "account", "software", "prepaids"),
  generi: voci("action", "adventure", "casual", "rpg", "racing", "simulation", "sports", "strategy"),
  giocatori: voci("singleplayer", "multiplayer", "co_op", "online_co_op", "local_co_op"),
};

const CAMPI = [
  // [chiave del filtro scelto, elenco da cui pescare, id del <select>, voce «nessun filtro»]
  ["piattaforma", "piattaforme", "f-piattaforma", "Tutte"],
  ["tipo", "tipi", "f-tipo", "Tutti"],
  ["genere", "generi", "f-genere", "Tutti"],
  ["giocatori", "giocatori", "f-giocatori", "Tutti"],
];

const oraBreve = (data) => data.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
/** «oggi alle 21:30» oppure «il 25 nov alle 20:00». */
function quando(iso) {
  const data = new Date(iso);
  const oggi = data.toDateString() === new Date().toDateString();
  return `${oggi ? "oggi" : `il ${data.toLocaleDateString("it-IT", { day: "numeric", month: "short" })}`} alle ${oraBreve(data)}`;
}
const descrizione = (gioco) => `${nome({ id: gioco.tipo, nome: gioco.tipo })} per ${platformName(gioco.piattaforma)}`;

// ---- Stato e richieste ------------------------------------------------------

const stato = $("stato");
const waitingNote = $("waiting");
const vista = $("vista");
// The app says how long ago this device last asked the site (personal.net.sinceLastFetch):
// the first request then waits only what is left of the 5 seconds. Older apps: 5 seconds.
// The chips count their seconds with the same pace (chipQueue).
const PACE_MS = 5000;
const coda = creaCoda({
  intervallo: PACE_MS,
  ultimaFa: () => (typeof personal.net.sinceLastFetch === "function" ? personal.net.sinceLastFetch(SITO) : null),
});
// With onBack the app's arrow and Back key go back inside the skill: no back buttons of its
// own. Older apps have no onBack, and keep them.
const conOnBack = typeof personal.app.onBack === "function";

// The countdown next to the number of results: «Apro Elden Ring tra 3 s…». Only to be seen
// (aria-hidden): a screen reader hears it once, from `announceWait`, not every second.
const countdown = $("conto");
let countdownTimer = null;

function stopCountdown() {
  clearInterval(countdownTimer);
  countdownTimer = null;
  countdown.textContent = "";
}

/** Counts down `ms` for the game being opened; at zero it stays, without a number, until `stopCountdown`. */
function startCountdown(titolo, ms) {
  stopCountdown();
  const end = performance.now() + ms;
  const write = () => (countdown.textContent = countdownText(titolo, end - performance.now()));
  write();
  countdownTimer = setInterval(write, 250);
  const seconds = Math.ceil(ms / 1000);
  announceWait(`Apro ${titolo} tra ${seconds} ${seconds === 1 ? "secondo" : "secondi"}…`);
}

/** Il messaggio sotto la ricerca: ciò che la skill sta facendo per l'utente, o un errore. */
function avvisa(testo, errore = false) {
  waitingNote.textContent = "";
  stato.textContent = testo;
  stato.classList.toggle("errore", errore);
}

/**
 * A wait (at most the 5 seconds of the queue), said only to screen readers, in a region of
 * its own: the visible message and the layout under it do not move.
 */
function announceWait(testo) {
  waitingNote.textContent = testo;
}

/**
 * Scarica una pagina del sito quando è il suo turno nella coda. Restituisce `undefined` se
 * al suo turno `utile()` dice che non serve più. Una ricerca senza risultati arriva come
 * 404 con la pagina completa: con `anche404` la si legge lo stesso. `onDepart()`: called when
 * the request leaves, after its wait in the queue. `byHand`: asked by hand (the queue's second
 * class); `onQueued(promote)`: gets the function that moves the waiting request up a class.
 */
async function pagina(url, { priorita = false, byHand = false, anche404 = false, utile = null, onDepart = null, onQueued = null } = {}) {
  // Gli indirizzi arrivano anche dall'archivio: prima di chiedere al sito si ricontrolla che
  // sia una pagina che la skill può leggere. Un errore che riguarda solo questa pagina non
  // deve fermare gli aggiornamenti delle altre (vedi aggiorna.js).
  const soloQuesta = (messaggio) => Object.assign(new Error(messaggio), { soloQuestaPagina: true });
  if (!paginaDelSito(url)) throw soloQuesta("Questo indirizzo non è una pagina di Allkeyshop che la skill può leggere.");
  // A page the user waits for (sheet, chip, search) that fails for the site or the network
  // stops the round too (SPEC 1.2.5, decision 13). By hand and the round are the updater's.
  try {
    // `onDepart`: the turn has come and the request leaves now (the platform chips stop waiting).
    const risposta = await coda.accoda(() => {
      onDepart?.();
      return personal.net.fetch(url).catch((e) => { throw explainPace(e, { countdown: priorita }); });
    }, { priorita, byHand, utile, onQueued });
    if (risposta === undefined) return undefined;
    if (risposta.status === 404 && !anche404) throw soloQuesta("Questa pagina non c'è più su Allkeyshop.");
    if (!risposta.ok && risposta.status !== 404) {
      throw new Error(`Allkeyshop ha risposto con un errore (${risposta.status}). Riprova tra poco.`);
    }
    return risposta.text();
  } catch (errore) {
    if (priorita) aggiornatore.requestFailed(errore);
    throw errore;
  }
}

let impostazioni;
let desideri;
let copertine;
let negozi;
/** Saved covers by product (copertine.js): only the valid ones, checked once when read. */
let covers = new Map();
const coverMap = (docs) => new Map(docs.map((d) => [d.id, validCover(d.data)]).filter(([, url]) => url));
let elenchi = FILTRI_INIZIALI;
let scelti = {};
// The order of the list (ordine.js): saved in `impostazioni/main`, the same on every device.
let ordineLista = "aggiunta";
/**
 * staleLabel for the current `contesto`, once per document: a redraw asks it several times
 * for each entry. `contesto` is always replaced, never changed, so a new one empties the memory.
 */
let staleMemo = { contesto: null, perDoc: new WeakMap() };
function vecchia(dati) {
  if (!dati || typeof dati !== "object") return staleLabel(dati, contesto);
  if (staleMemo.contesto !== contesto) staleMemo = { contesto, perDoc: new WeakMap() };
  if (!staleMemo.perDoc.has(dati)) staleMemo.perDoc.set(dati, staleLabel(dati, contesto));
  return staleMemo.perDoc.get(dati);
}
/** An entry that shows «Conviene» now: the row, the filter and the order agree. */
const convieneOra = (dati) => !vecchia(dati) && Boolean(testoOccasione(dati));
// La lista: un documento per gioco ed edizione nella raccolta `desideri` (vedi `documentoDesiderio`).
let lista = [];
// The key shops seen so far on the pages read (collection `negozi`, one document per shop:
// the site's id, `{ nome }`). From them the app draws the «Negozi» setting.
let shops = [];
// The ids of every document of `negozi`, read at the start.
let shopIds = new Set();
// Chi compra: il paese dell'utente (dall'app), la soglia e i segni sui negozi (dalle
// impostazioni della skill, che l'utente vede nelle Impostazioni dell'app), i nomi dei negozi
// dell'archivio e quali di loro si possono segnare. Se il paese cambia l'app ricarica la
// skill; un negozio si evita anche da qui, con «Evita».
let contesto = { paese: "IT", soglia: 0, segni: {}, nomi: new Map(), segnabili: new Set(), swipe: false, android: false, annullaSecondi: SECONDI };

/** Le impostazioni della skill, come le dà l'app, dentro `contesto`. */
function usaImpostazioni(valori) {
  const segni = valori.negozi && typeof valori.negozi === "object" ? valori.negozi : {};
  // The default for the platform is the app's: here only what it gives.
  contesto = { ...contesto, segni, soglia: sogliaInCentesimi(valori["soglia-ufficiale"]), swipe: valori["swipe-lista"] === true, annullaSecondi: secondi(valori["annulla-secondi"]) };
  document.body.classList.toggle("swipe", contesto.swipe);
}

/** The shops of the archive as they are used: a numeric id and a name the app would show. */
const readShops = (docs) => docs.filter((d) => isShopId(d.id) && isLabel(d.data?.nome)).slice(0, MAX_SHOPS).map((d) => ({ id: d.id, nome: d.data.nome }));

/**
 * Gives the app the elements of «Negozi» (the official stores and the shops of the archive)
 * and keeps in `contesto` the names and which shops can be marked. The app writes the list
 * only when it has changed. If it refuses it, the list of before stays: nothing else stops.
 */
async function sendShops() {
  const options = shopOptions(contesto.paese, shops, contesto.segni);
  contesto = {
    ...contesto,
    nomi: new Map(shops.map((s) => [s.id, s.nome])),
    segnabili: new Set(options.filter((o) => o.group === "chiavi").map((o) => o.id)),
  };
  try {
    usaImpostazioni(await personal.settings.setOptions("negozi", options));
  } catch {
    // The marks already read stay in use.
  }
}

/**
 * Keeps the shops of a page just read that the archive does not have yet, and gives the app the
 * new list. True if it added any.
 */
async function keepShops(prodotto) {
  // Every document of the archive counts as there, also one the list cannot show: never written over.
  const added = newShops(prodotto, new Set([...shopIds, ...shops.map((s) => s.id)]));
  const saved = [];
  try {
    for (const shop of added) {
      await negozi.put(shop.id, { nome: shop.nome });
      saved.push(shop);
      shopIds.add(shop.id);
    }
  } catch {
    // Best effort: the prices do not need the archive; the next page tries the others again.
  }
  if (!saved.length) return false;
  // Another page may have added the same shop meanwhile: one per id, or the app refuses the list.
  shops = [...new Map([...shops, ...saved].map((s) => [s.id, s])).values()];
  await sendShops();
  return true;
}

/** The skill's --inchiostro (style.css): the two change together. */
const INCHIOSTRO = "#14232b";

/**
 * The text on a pressed platform chip, whose background is the accent: the app's ink or the
 * skill's, whichever stands out more (contrasto.js; SPEC 1.2.2, decision 1). Invalid colours
 * leave the app's ink of the stylesheet.
 */
function inkForChips(theme) {
  const testo = textOn(theme?.accent, [theme?.accentInk, INCHIOSTRO]);
  // An accent that is not #rrggbb: the chips fall back to --gp-accent-ink, not to an old ink.
  if (testo) document.documentElement.style.setProperty("--testo-gettone", testo);
  else document.documentElement.style.removeProperty("--testo-gettone");
  // The drawing in the circle of a swipe: on the accent darkened as the CSS does (80% accent, 20% ink).
  const cerchio = mixColors(theme?.accent, INCHIOSTRO, 0.8);
  const testoCerchio = cerchio && textOn(cerchio, ["#ffffff", INCHIOSTRO]);
  if (testoCerchio) document.documentElement.style.setProperty("--testo-cerchio", testoCerchio);
  else document.documentElement.style.removeProperty("--testo-cerchio");
}

try {
  const ctx = await personal.ready();
  contesto = { ...contesto, android: ctx?.platform === "android" };
  inkForChips(ctx?.theme);
  personal.app.onThemeChange?.(inkForChips);
  if (typeof personal.settings?.setOptions !== "function" || typeof personal.app.paese !== "function") {
    throw new Error("serve una versione più recente di Personal. Aggiorna l'app e riapri la Lista desideri.");
  }
  impostazioni = personal.storage.collection("impostazioni");
  desideri = personal.storage.collection("desideri");
  copertine = personal.storage.collection("covers");
  negozi = personal.storage.collection("negozi");
  contesto = { ...contesto, paese: await personal.app.paese() };
  usaImpostazioni(await personal.settings.get());
  const docs = await negozi.list();
  shopIds = new Set(docs.map((d) => d.id));
  shops = readShops(docs);
  // The publishers' stores are in the list from the first opening (STARTING_SHOPS).
  if (!(await keepShops(STARTING_SHOPS))) await sendShops();
  const salvate = (await impostazioni.get("main"))?.data ?? {};
  elenchi = { ...FILTRI_INIZIALI, ...salvate.elenchi };
  scelti = salvate.filtri ?? {};
  ordineLista = cleanOrder(salvate.ordine);
  lista = await desideri.list();
  covers = coverMap(await copertine.list());
} catch (errore) {
  avvisa(`La skill non è riuscita a partire: ${errore.message}`, true);
  throw errore;
}

/**
 * Writes an entry of the list with `conta` as it is stored now: only «Nel totale della lista»
 * (sceltaTotale) writes Cala's choice, so a write built from the list in memory (a price
 * refresh, a sheet) does not undo a choice made meanwhile. `da`: the stored entry the choice
 * comes from, when the entry changes id (another edition).
 */
async function salvaVoce(id, dati, da = id) {
  const ora = await desideri.get(da);
  const { conta, ...resto } = dati;
  await desideri.put(id, isChosen(ora?.data) ? { ...resto, conta: true } : resto);
}

const aggiornatore = creaAggiornatore({
  voci: () => lista,
  scarica: pagina,
  salva: (id, dati) => salvaVoce(id, dati),
  contesto: () => contesto,
  letta: keepShops,
  // «Aggiorno 12 di 90» moves at every page of a round.
  cambiato: () => ridisegna(),
});

/**
 * Porta la lista al passo con chi compra, dopo l'apertura e dopo ogni cambio dei segni sui
 * negozi: ciò che dipende solo dalle impostazioni si corregge subito, senza richieste; le
 * voci i cui prezzi non valgono più (e quelle più vecchie di 12 ore) passano dalla coda.
 */
async function allineaLista() {
  const adesso = new Date();
  for (const { id } of lista) {
    try {
      // La lista cambia mentre si scrive: si riparte ogni volta dalla voce com'è adesso, e si
      // lascia stare quella che l'aggiornatore sta già rileggendo dal sito.
      const voce = lista.find((v) => v.id === id);
      if (!voce || aggiornatore.inCorso(voce.data?.pagina)) continue;
      const dati = riallineata(voce.data, contesto, adesso);
      if (dati) await salvaVoce(id, dati);
    } catch {
      // Una voce illeggibile o non salvata resta com'è: la lista la mostra comunque.
    }
  }
  try {
    // In the order of the list, fixed now (ordine.js).
    aggiorna(aggiornatore.aggiornaTutte(daAggiornare(roundOrder(lista, ordineLista, convieneOra), adesso, contesto)));
  } catch (errore) {
    avvisa(`I prezzi non si aggiornano da soli: ${errore.message}`, true);
  }
}

/**
 * Una domanda all'utente, in una finestra dentro la pagina (nel riquadro `confirm()` non
 * esiste). `bottoni`: `[testo, valore, classe]`; si risolve con il valore scelto, o `null`
 * se l'utente chiude con Esc. Il fuoco parte dall'ultimo bottone, quello che non cambia nulla.
 */
function chiediConferma(testo, bottoni) {
  return new Promise((risposta) => {
    const finestra = el("dialog", { className: "finestra" }, el("p", { id: "domanda", textContent: testo }));
    // Il testo della domanda è ciò che un lettore di schermo deve dire all'apertura.
    finestra.setAttribute("role", "alertdialog");
    finestra.setAttribute("aria-labelledby", "domanda");
    const chiudi = (valore) => {
      finestra.close();
      finestra.remove();
      risposta(valore);
    };
    const azioni = el("div", { className: "azioni" }, ...bottoni.map(([nome, valore, classe]) => bottone(classe, nome, () => chiudi(valore))));
    finestra.append(azioni);
    finestra.addEventListener("cancel", (evento) => {
      evento.preventDefault();
      chiudi(null);
    });
    document.body.append(finestra);
    finestra.showModal();
    azioni.lastChild.focus();
  });
}

/** L'etichetta che dice se una chiave si attiva nel paese dell'utente. */
function etichettaAttivazione(stato, offerta) {
  // Lo stato arriva anche dall'archivio: ciò che non è uno dei tre vale «da verificare».
  const noto = STATI.includes(stato) ? stato : "da-verificare";
  // A disc always reads «Da verificare dove si compra» (etichettaStato): its colour says the same.
  const classe = noto === "no" && isDisc(offerta) ? "da-verificare" : noto;
  return el("em", { className: `etichetta attivazione ${classe}`, textContent: etichettaStato(noto, offerta, contesto.paese) });
}

const maiuscola = (testo) => testo.charAt(0).toUpperCase() + testo.slice(1);

/**
 * The labels that say whether an offer can be used: for an account none, otherwise the
 * activation in the country (for a disc, where it is bought: `etichettaStato`); then the language, when the key has only some. `offerta`: an
 * offer of the page or the saved `migliore` of an entry, with its `tipo`.
 */
function useLabels(offerta, stato, lingua) {
  const labels = [];
  if (offerta.tipo !== "account") labels.push(etichettaAttivazione(stato, offerta));
  if (typeof lingua === "string" && lingua) labels.push(el("em", { className: "etichetta lingua", textContent: maiuscola(lingua) }));
  return labels;
}

// ---- Viste ------------------------------------------------------------------

// Il numero dell'ultima cosa chiesta dall'utente (una ricerca, una scheda, il ritorno alla
// lista): una risposta che arriva per una richiesta più vecchia si scarta.
let richiesta = 0;
// User requests (`chiedi`) still waiting for their answer: more results do not jump ahead of them.
let asking = 0;
// Come ridisegnare ciò che si sta guardando quando la lista o gli aggiornamenti cambiano.
// Ridisegnare non è navigare: non tocca `richiesta` né il messaggio di stato.
let ridisegna = () => {};

function cambiaVista(nomeVista, comeRidisegnare) {
  fermaTitolo();
  // Leaving the results: their observer (and with it the old list) goes, and so does the countdown.
  stopCountdown();
  // Leaving a game's sheet: the pages of its other platforms still on their way are no longer
  // wanted, and the chips pressed but not read yet are not read.
  if (nomeVista !== "scheda") leaveSheet();
  moreObserver?.disconnect();
  moreObserver = null;
  document.body.dataset.vista = nomeVista;
  ridisegna = comeRidisegnare;
  // A list redraw postponed for a finger or a moving row is moot now: apriLista draws the list
  // when it comes back, and the new view must not be drawn again for it (SPEC 1.2.5, decision 4).
  ridisegnoRimandato = false;
}

const conFuoco = (chiave) => [...vista.querySelectorAll("[data-fuoco]")].find((nodo) => nodo.dataset.fuoco.startsWith(chiave));

/**
 * Ridisegna senza far perdere il posto a chi usa la tastiera: il fuoco torna sull'elemento con lo stesso nome.
 * The page does not move either: the focus comes back without scrolling, and a row that started
 * on screen and is still there goes back to the same distance from the top (rows above it may
 * have changed height, or gone): the row with the focus, else the first one.
 */
function conIlFuoco(disegna) {
  const chiave = document.activeElement?.dataset?.fuoco;
  const onScreen = screenAnchors();
  disegna();
  if (chiave) conFuoco(chiave)?.focus({ preventScroll: true });
  holdAnchors(onScreen, chiave);
}

// An element with a focus key is held by its row: the buttons at the foot of a row move when
// the line above them changes («Aggiorno…», «Prezzi di …»).
const anchorTop = (node) => (node.closest("li") ?? node).getBoundingClientRect().top;

// The row the last redraw held, where it was meant to be and the scroll it left. Rows are not
// whole pixels high and the scroll is: while the page has not moved since, the next redraw aims
// at the same place, so the part of a pixel lost at every redraw does not add up.
let held = null;

/**
 * The elements with a focus key whose row starts on screen, top to bottom, with the distance
 * of that row from the top; none at the top of the page.
 */
function screenAnchors() {
  const scroll = document.scrollingElement.scrollTop;
  if (!scroll) return [];
  const anchors = [...vista.querySelectorAll("[data-fuoco]")]
    .map((node) => ({ key: node.dataset.fuoco, top: anchorTop(node) }))
    .filter(({ top }) => top >= 0 && top < innerHeight);
  // Only the part of a pixel: a row that moved more (a line of state above the list) stays where it is now.
  const same = held?.scroll === scroll && anchors.find(({ key }) => key === held.key);
  if (same && Math.abs(same.top - held.top) < 1) same.top = held.top;
  return anchors;
}

/**
 * Scrolls so that a row of `anchors` still on the page is where it was: the row with the focus
 * (`focused`), so that it does not leave the screen, else the first one.
 */
function holdAnchors(anchors, focused) {
  if (!anchors.length) return;
  const nodes = new Map([...vista.querySelectorAll("[data-fuoco]")].map((node) => [node.dataset.fuoco, node]));
  const anchor = anchors.find(({ key }) => key === focused && nodes.has(key)) ?? anchors.find(({ key }) => nodes.has(key));
  if (!anchor) return;
  scrollBy(0, anchorTop(nodes.get(anchor.key)) - anchor.top);
  held = { ...anchor, scroll: document.scrollingElement.scrollTop };
}

/**
 * Una richiesta fatta dall'utente: mostra l'attesa e gli errori, purché nel frattempo non
 * abbia chiesto altro. `lavoro` riceve `attuale()`, che dice se la richiesta è ancora l'ultima.
 */
async function chiedi(messaggio, lavoro) {
  const questa = ++richiesta;
  const attuale = () => questa === richiesta;
  // Another choice of the user stops the countdown of the one before.
  stopCountdown();
  announceWait(messaggio);
  asking++;
  try {
    await lavoro(attuale);
  } catch (errore) {
    if (attuale()) avvisa(errore.message, true);
  } finally {
    asking--;
  }
}

// ---- Filtri -----------------------------------------------------------------

function disegnaFiltri() {
  for (const [chiave, elenco, id, tutti] of CAMPI) {
    const scelta = scelti[chiave] ?? "";
    $(id).replaceChildren(
      el("option", { value: "", textContent: tutti }),
      ...elenchi[elenco].map((v) => el("option", { value: v.id, textContent: nome(v), selected: v.id === scelta })),
    );
  }
}

function leggiFiltri() {
  return Object.fromEntries(CAMPI.map(([chiave, , id]) => [chiave, $(id).value]));
}

// ---- Ricerca ----------------------------------------------------------------

/**
 * An image element for a `data:` address only (a checked cover, or what personal.net.image
 * gave): nothing the skill shows ever loads from the web.
 */
function dataImage(img, url) {
  if (typeof url === "string" && url.startsWith("data:image/")) img.src = url;
  return img;
}

/** Shows a checked cover (`covers`) in `img`; without one, the empty frame. */
function showCover(img, url) {
  if (url) dataImage(img, url).decode?.().catch(() => img.removeAttribute("src"));
  return img;
}

/** `dettaglio`: the line under the title, or a list of lines (one per edition, then the types). */
function rigaGioco({ titolo, copertina: cover, key, dettaglio, nastro = false }, alClic, fuoco) {
  const copertina = showCover(el("img", { className: "copertina", alt: "" }), cover);
  // A cover that arrives later fills this frame (fillCover).
  if (key) copertina.dataset.cover = key;
  // In the list the title stays on one line and, when it does not fit, runs while it is looked
  // at (misuraTitoli); the copy that follows it is drawn by the CSS, so the text is there once,
  // for every reader.
  const nome = nastro
    ? el("strong", { className: "titolo-riga" }, el("span", { className: "nastro", textContent: titolo }))
    : el("strong", { textContent: titolo });
  if (nastro) nome.firstChild.dataset.copia = titolo;
  // Lines on their own: a reader hears them in the same order, apart («Standard: PC, PS5; Deluxe: Switch 2»).
  const righe = Array.isArray(dettaglio)
    ? el("span", { className: "lines" }, ...dettaglio.map((riga, i) =>
        el("span", {}, riga, i < dettaglio.length - 1 ? el("span", { className: "solo-lettori", textContent: "; " }) : "")))
    : el("span", { textContent: dettaglio });
  const testo = el("div", {}, nome, righe);
  const riga = bottone("gioco", "", alClic, { fuoco });
  riga.append(copertina, testo);
  return riga;
}

let ultimaRicerca = null;
// Loads the next results when the end of the list comes into view (one observer at a time).
let moreObserver = null;

const resultRow = (r) => {
  const key = coverKey({ prodotto: r.id });
  const copertina = coverFor(key);
  return el("li", {}, rigaGioco({ ...r, copertina, key, dettaglio: descrizione(r) }, () => apriScheda(r, mostraRisultati), `apri:${r.pagina}`));
};

/**
 * Covers of the open search (copertine.js, createSearchCovers): all together, in memory only,
 * kept from one search to the next while the skill is open (SPEC 1.2.5, decision 6); only from
 * the CDN (a blog image is on www and would take the pages' turns). Older apps have no
 * net.image: the results keep their empty frame.
 */
const searchCovers =
  typeof personal.net.image === "function"
    ? createSearchCovers({ image: (url) => personal.net.image(url), trusted: cdnImage, onLoad: (key, url) => fillCover(key, url) })
    : null;

/** A game's cover: the saved one, or the one of the open search. */
const coverFor = (key) => covers.get(key) ?? searchCovers?.get(key);

/** Fills the empty frames of `key` on screen (a result, a row, an open sheet) with `url`. */
function fillCover(key, url) {
  for (const img of document.querySelectorAll(`img.copertina[data-cover="${CSS.escape(key)}"]:not([src])`)) showCover(img, url);
}

/** How many results there are, under the search (not a wait: it stays on screen). */
function countResults() {
  const { testo, risultati, page, pages, totale } = ultimaRicerca;
  const count = risultati.length === 1 ? "1 risultato" : `${risultati.length} risultati`;
  if (page < pages) avvisa(`${count} di ${totale}. Per restringere, scrivi un titolo più preciso o usa i filtri.`);
  else if (!risultati.length) avvisa(`Nessun risultato per «${testo}». Prova con un titolo più corto o togli un filtro.`);
  else avvisa(`${count}.`);
}

function mostraRisultati() {
  const { risultati, page, pages } = ultimaRicerca;
  cambiaVista("risultati", () => {});
  const list = el("ul", { className: "giochi" }, ...risultati.map(resultRow));
  const more = page < pages ? el("div", { className: "more" },
    el("div", { className: "loading" }),
    bottone("quieto", "Mostra altri", () => loadMore(list, more), { fuoco: "altri" })) : "";
  vista.replaceChildren(conOnBack ? "" : bottone("quieto", "Torna alla tua lista", apriLista), list, more);
  countResults();
  if (more) {
    moreObserver = new IntersectionObserver((voci) => voci.some((v) => v.isIntersecting) && loadMore(list, more));
    moreObserver.observe(more);
  }
}

/**
 * The next 24 results, in the same queue as every request (5 seconds apart, after whatever
 * the user already asked for), without a game twice. A page that arrives is kept for this
 * search even if the user has meanwhile opened a game, so Back does not ask for it again;
 * it is drawn only into the list still on screen.
 */
async function loadMore(list, more) {
  const search = ultimaRicerca;
  if (asking || more.classList.contains("in-corso") || search.page >= search.pages) return;
  const asked = richiesta;
  const sameSearch = () => ultimaRicerca === search;
  const onScreen = () => list.isConnected && richiesta === asked;
  // Whoever is on «Mostra altri» when the results arrive goes on to the first new game (or
  // the last one): the button may go away, and the focus must not go with it.
  const moveOn = (row) => onScreen() && more.contains(document.activeElement) && row?.querySelector("button")?.focus();
  const finish = () => {
    moveOn(list.lastElementChild);
    moreObserver?.disconnect();
    more.remove();
  };
  more.classList.add("in-corso");
  announceWait("Carico altri risultati…");
  try {
    const html = await pagina(urlRicerca(search.testo, search.filtri, search.page + 1), { priorita: true, anche404: true, utile: sameSearch });
    if (html === undefined || !sameSearch()) return;
    const read = readMoreResults(html, search.page + 1);
    const risultati = mergeResults(search.risultati, read.risultati);
    const added = risultati.slice(search.risultati.length);
    ultimaRicerca = { ...search, risultati, page: read.page, pages: read.pages, totale: read.totale };
    searchCovers?.load(added);
    if (!onScreen()) return;
    const rows = added.map(resultRow);
    list.append(...rows);
    moveOn(rows[0]);
    if (read.page >= read.pages) finish();
    else if (added.length) {
      // Still in view (few new games): the observer would not fire again by itself.
      moreObserver?.unobserve(more);
      moreObserver?.observe(more);
    } else {
      // Nothing new on this page: the next one only on «Mostra altri».
      moreObserver?.unobserve(more);
    }
    countResults();
  } catch (errore) {
    if (!sameSearch()) return;
    if (errore.pageIgnored) ultimaRicerca = { ...ultimaRicerca, pages: ultimaRicerca.page };
    if (!onScreen()) return;
    if (errore.pageIgnored) finish();
    // After an error nothing reloads by itself: «Mostra altri» tries again.
    else moreObserver?.unobserve(more);
    avvisa(errore.message, !errore.pageIgnored);
  } finally {
    more.classList.remove("in-corso");
  }
}

function cerca(testo) {
  scelti = leggiFiltri();
  return chiedi(`Cerco «${testo}»…`, async (attuale) => {
    const html = await pagina(urlRicerca(testo, scelti), { priorita: true, anche404: true, utile: attuale });
    if (html === undefined || !attuale()) return;
    const { filtri, ...ricerca } = leggiRicerca(html);
    // Gli elenchi dei filtri si sostituiscono solo se il sito li ha mandati.
    for (const [, elenco] of CAMPI) if (filtri[elenco].length) elenchi = { ...elenchi, [elenco]: filtri[elenco] };
    disegnaFiltri();
    salvaImpostazioni({ elenchi, filtri: scelti }).catch(() => {});
    ultimaRicerca = { testo, filtri: scelti, ...ricerca };
    mostraRisultati();
    searchCovers?.load(ultimaRicerca.risultati);
  });
}

// ---- Scheda di un gioco -----------------------------------------------------

/** Apre un indirizzo del sito nel browser: l'app chiede conferma all'utente. */
async function apriNelBrowser(url) {
  if (typeof personal.app.openExternal !== "function") {
    // Versioni dell'app che non sanno aprire i link: mostriamo l'indirizzo da copiare.
    avvisa(`Apri questo indirizzo nel browser: ${url}`);
    return;
  }
  try {
    await personal.app.openExternal(url);
  } catch (errore) {
    if (errore.message !== "Apertura annullata") avvisa(errore.message, true);
  }
}

const TYPE_NAMES = { chiave: "Chiave", gift: "Gift", account: "Account", disco: "Disco", credito: "Credito" };
const typeName = (offerta) => (Object.hasOwn(TYPE_NAMES, offerta.tipo) ? TYPE_NAMES[offerta.tipo] : TYPE_NAMES.chiave);

/**
 * Where the best offer comes from: «da GAMESEAL, regione STEAM EU, con il coupon X»; what is
 * not a key says so («da Amazon.fr, disco»). A disc has no region: its label is the edition.
 */
const offerSource = (migliore) =>
  [
    `da ${migliore.negozio}`,
    typeName(migliore) !== TYPE_NAMES.chiave && typeName(migliore).toLowerCase(),
    migliore.tipo !== "disco" && migliore.regione && `regione ${migliore.regione}`,
    migliore.coupon && `con il coupon ${migliore.coupon}`,
  ].filter(Boolean).join(", ");

const onlyKeys = (tipi) => onlyType(tipi, "chiavi");
/** What a list entry or a sheet says when no offer is shown: `stale` is the entry's staleLabel. */
const noKeyText = (stale, tipi) => {
  const cosa = onlyKeys(tipi) ? "Nessuna chiave" : "Nessuna offerta";
  return stale ? `${cosa} in vendita` : `${cosa} che puoi usare`;
};

/** The cover the sheet on screen shows for `key`: a sheet drawn again keeps it (copertine.js, sheetCover). */
const shownCover = (key) => [...vista.querySelectorAll("img.copertina.grande[src]")].find((img) => img.dataset.cover === key)?.src;

/** The top of a game sheet: cover, title (where the focus goes, «titolo») and the lines below it. */
function sheetHeader(titolo, key, ...righe) {
  const cover = sheetCover({ saved: covers.get(key), search: searchCovers?.get(key), shown: shownCover(key) });
  const copertina = showCover(el("img", { className: "copertina grande", alt: "" }), cover);
  // A cover that arrives while the sheet is open fills this frame (copertine.onChange).
  if (key) copertina.dataset.cover = key;
  const h1 = el("h1", { textContent: titolo, tabIndex: -1 });
  h1.dataset.fuoco = "titolo";
  return el("header", { className: "testata" }, copertina, el("div", {}, h1, ...righe.map((riga) => el("p", { textContent: riga }))));
}

/** The best offer on a sheet: price, where it comes from and its labels. */
function priceLines(migliore, ...etichette) {
  // The focus comes here when what had it goes away (a chip whose prices arrived, a row of
  // «Piattaforme» that went into the big price).
  const cifra = el("p", { className: "cifra", textContent: prezzoTesto(migliore.centesimi), tabIndex: -1 });
  cifra.dataset.fuoco = "prezzo";
  return [
    cifra,
    el("p", { className: "da", textContent: offerSource(migliore) }),
    el("p", { className: "stato-chiave" }, ...etichette),
  ];
}

/**
 * La barra di confronto: intera è il prezzo ufficiale, la parte piena è il prezzo migliore.
 * `nonScelto`: an official store sells the edition, but the user's marks leave it out.
 */
function confronto(migliore, ufficiale, nonScelto = false) {
  // A free price is the official store's own gift: nothing to compare (Cala, 09/12/2026).
  if (migliore?.centesimi === 0) return "";
  const r = risparmio(migliore, ufficiale);
  if (!r) {
    const testo = nonScelto
      ? "Il negozio ufficiale che vende questa edizione non è tra quelli che hai scelto nelle impostazioni."
      : `Prezzo ufficiale non disponibile ${nelPaese(contesto.paese)} per questa edizione.`;
    return el("p", { className: "nota", textContent: testo });
  }
  const barra = el("div", { className: "barra" }, el("div", { className: "barra-piena" }));
  barra.firstChild.style.width = `${Math.max(0, Math.min(100, 100 - r.percento))}%`;
  const testo = r.centesimi > 0
    ? `Su ${ufficiale.negozio} costa ${euro(ufficiale.centesimi)}: risparmi ${euro(r.centesimi)} (${r.percento}%).`
    : `Su ${ufficiale.negozio} costa ${euro(ufficiale.centesimi)}: qui non si risparmia.`;
  return el("div", { className: "confronto" }, barra, el("p", { textContent: testo }));
}

/**
 * «Conviene», with who and by how much (occasioni.js): the official store or a preferred
 * shop that costs little more than the best price. `dati`: the fields of an entry
 * (`occasione`, `migliore`, `ufficiale`). The nodes to show, or none.
 */
function worthIt(dati) {
  const testo = testoOccasione(dati);
  return testo ? [el("em", { className: "etichetta occasione", textContent: testo.etichetta }), el("span", { textContent: testo.testo })] : [];
}

function rigaPrezzo(offerta, scelta) {
  const tipo = typeName(offerta);
  const dettagli = [offerta.regione, offerta.coupon && `coupon ${offerta.coupon}`].filter(Boolean).join(", ");
  const marks = [
    preferred(offerta, contesto) && el("em", { className: "etichetta preferito", textContent: "Preferito" }),
    avoided(offerta, contesto) && el("em", { className: "etichetta", textContent: "Evitato" }),
    ignored(offerta, scelta, contesto) && el("em", { className: "etichetta", textContent: "Ignorato" }),
  ].filter(Boolean);
  const negozio = el("div", {},
    el("strong", { textContent: offerta.negozio }),
    // Un account e un disco non sono una chiave: vanno notati.
    el("em", { className: ["account", "disco"].includes(offerta.tipo) ? "etichetta account" : "etichetta", textContent: tipo }),
    ...marks,
    ...useLabels(offerta, statoOfferta(offerta, contesto.paese), linguaOfferta(offerta)),
    el("span", { textContent: dettagli }));
  const apri = bottone("quieto", "Apri", () => apriNelBrowser(linkOfferta(offerta)), {
    etichetta: `Apri l'offerta di ${offerta.negozio}, ${tipo.toLowerCase()} ${offerta.centesimi === 0 ? "gratis" : `a ${euro(offerta.centesimi)}`}`,
  });
  return el("li", {}, el("b", { textContent: prezzoTesto(offerta.centesimi) }), negozio, apri);
}

// ---- The open sheet: one game, on one or more platforms -----------------------

/** A page of the site parsed by the browser, only to be read (scripts do not run, nothing loads). */
const parsePage = (html) => new DOMParser().parseFromString(html, "text/html");

/**
 * The sheet on screen, or `null` elsewhere: a game on the platforms read so far. `riga`: the
 * «Platforms» row of the site (piattaforme.js); `lette`: the pages read in this sheet, by
 * pageKey, `{ gioco, prodotto, letto }`; `carico`: those of «Altre piattaforme» being read,
 * with their short name; `falliti`: the pages that did not arrive; `edizioni`: the edition
 * shown for each page; `attuale`: the page shown under the platforms; `tipi`: the offer types
 * pressed, which hold for the platform in the big price (a platform in the list has its own);
 * `ritorno`: where the focus goes back (a key, or keys in order: apriScheda).
 */
let foglio = null;

function nuovoFoglio(gioco, indietro, ritorno) {
  // A game already in the list keeps the title and the cover of its row (ordine.js), whichever
  // platform the sheet opens on.
  const blocco = inGroup(lista, findGroup(lista, gioco.id, [gioco.pagina]));
  const primo = blocco.length ? addedFirst(blocco).data : { titolo: gioco.titolo, prodotto: gioco.id };
  const f = {
    titolo: primo.titolo, tipo: gioco.tipo, prodotto: gioco.id, copertina: coverKey(primo), indietro, ritorno,
    riga: [], lette: new Map(), carico: new Map(), falliti: new Map(), edizioni: new Map(), attuale: null, tipi: null, voluta: null,
  };
  f.chips = chipQueue(f);
  return f;
}

/** The sheet on screen is left: its chips not read yet are not read (gettoni.js). */
function leaveSheet() {
  foglio?.chips.clear();
  foglio = null;
  // The seconds of the old sheet stop here, so that a chip of the next one starts its own timer.
  stopChipTimer();
}

/** A platform of the site's «Platforms» row, as a game of the results. */
const gameOfRow = (f, p) => ({ id: null, titolo: f.titolo, pagina: p.pagina, tipo: f.tipo, piattaforma: { id: p.id, nome: p.nome }, immagine: null });
const rowOf = (f, key) => f.riga.find((p) => pageKey(p.pagina) === key);
const nameOfRow = (f, key) => rowOf(f, key)?.breve ?? "";
/** The page keys of the list's entries in the open game's block. */
const blockKeys = (f, block = bloccoDel(f)) => new Set(block.map((v) => pageKey(v.data.pagina)));

/**
 * Says a change of the chips in #waiting. A wait that starts within a second of the last news
 * («X in coda.», «Prezzi per X arrivati.») says it too, rather than replacing it before a
 * screen reader reads it. `news`: this text is such news.
 */
function announceChip(f, text, news = false) {
  const last = f.lastNews && Date.now() - f.lastNews.at < 1000 ? `${f.lastNews.text} ` : "";
  f.lastNews = news ? { text, at: Date.now() } : null;
  announceWait(news ? text : `${last}${text}`);
}

/**
 * The queue of the «Altre piattaforme» chips of the sheet `f` (gettoni.js): read one at a time
 * in the order pressed, each with its turn of the queue. The first of the queue goes to the
 * big price, unless the user chose something else meanwhile (`f.voluta`); the others join
 * «Piattaforme».
 */
function chipQueue(f) {
  const here = () => foglio === f;
  return createChipQueue({
    interval: PACE_MS,
    async read(key, { onWait, onStart, useful }) {
      const p = rowOf(f, key);
      if (!p) return undefined;
      const wait = (ms) => {
        onWait(ms);
        const s = Math.ceil(ms / 1000);
        // A chip removed meanwhile, or a sheet left, says nothing more.
        if (here() && useful() && s > 0) announceChip(f, `Leggo i prezzi per ${p.breve} tra ${s} ${s === 1 ? "secondo" : "secondi"}…`);
      };
      wait(await coda.userWait());
      return leggiPiattaforma(f, gameOfRow(f, p), { onWait: wait, onStart, utile: () => here() && useful() });
    },
    updated: () => here() && drawChipState(f),
    arrived(key, first) {
      if (!here()) return;
      announceChip(f, `Prezzi per ${nameOfRow(f, key)} arrivati.`, true);
      // The focus stays where it is (its chip, gone, has already passed it on: drawChips).
      if (first && f.voluta === key) mostraPiattaforma(f, key, document.activeElement?.dataset?.fuoco ?? null);
    },
    failed(key, error, first) {
      if (first && f.voluta === key) f.voluta = f.chips.first();
      if (here()) avvisa(`${nameOfRow(f, key)}: ${error.message}`, true);
    },
  });
}

/** The entries of the list in the open game's block: one per platform (piattaforme.js). */
const bloccoDel = (f) =>
  inGroup(lista, findGroup(lista, f.prodotto, [...f.riga.map((p) => p.pagina), ...[...f.lette.values()].map((l) => l.gioco.pagina)]));
/** The entry of the list for a platform's product, whatever its edition. */
const salvataDi = (gioco) => savedOf(gioco)[0] ?? null;
/** Every entry of the list for this platform: two editions, when two devices added one each offline. */
const savedOf = (gioco) => lista.filter((v) => v.data?.prodotto === gioco.id);

/** «PS4», «PS4 e PS5», «PC, PS4 e PS5». */

/**
 * Reads a platform's page for the open sheet `f`: a request of the user (5 seconds). The
 * prices of the list's entry for that page are saved too. `gioco`: a game as in the results;
 * for a platform of the row its id is `null` and comes from the page. `null` if, at its turn,
 * the sheet is no longer on screen. `onStart`: the request leaves (see `pagina`, `onDepart`).
 */
async function leggiPiattaforma(f, gioco, { onWait, onStart, utile = () => foglio === f } = {}) {
  const key = pageKey(gioco.pagina);
  if (!key || f.lette.has(key) || f.carico.has(key)) return null;
  f.carico.set(key, shortName(gioco.piattaforma));
  f.falliti.delete(key);
  if (foglio === f) ridisegna();
  try {
    // An update of the list has this page queued or on its way: the sheet waits for it instead
    // of asking again, and the update saves its prices (SPEC 1.2.5, decision 7). Without it, or
    // if it ends without the page, the sheet asks as before.
    const queued = aggiornatore.waitForPage(gioco.pagina, { onDepart: onStart, wanted: utile });
    let html = queued ? await queued : undefined;
    const fromList = html !== undefined;
    if (!fromList) {
      if (queued && !utile()) return null;
      html = await retryOnPace(() => pagina(gioco.pagina, { priorita: true, utile, onDepart: onStart }), { onWait, still: utile });
    }
    if (html === undefined) return null;
    const prodotto = leggiProdotto(html);
    // The page as a document only when its «Platforms» row or its product id is still needed.
    let doc;
    const page = () => (doc ??= parsePage(html));
    if (!f.riga.length) f.riga = readPlatforms(page(), gioco.pagina);
    const id = Number.isSafeInteger(gioco.id) ? gioco.id : readProductId(page());
    const letta = { gioco: { ...gioco, id, immagine: gioco.immagine ?? prodotto.immagine }, prodotto, letto: new Date() };
    // The shops not seen before go to the archive, so the prices know their names; if the
    // game is in the list, the prices just read update it too.
    await keepShops(prodotto);
    if (!fromList) aggiornatore.registra(gioco.pagina, prodotto).then(() => ridisegna());
    f.lette.set(key, letta);
    // The cover, once the page of its product arrived (the others say nothing about it).
    if (foglio === f && coverKey({ prodotto: id }) === f.copertina) askSheetCover(f);
    return letta;
  } catch (errore) {
    f.falliti.set(key, errore.message);
    throw errore;
  } finally {
    f.carico.delete(key);
    if (foglio === f) ridisegna();
  }
}

/**
 * The edition shown for a page read in the sheet: the one chosen here, else the one in the list,
 * else as on the page shown. `listFirst`: the one in the list comes first, for «Piattaforme»
 * (not the big price): an edition picked in the menu is only for the big price, until «Aggiorna la lista»
 * (Cala, 08/12/2026).
 */
function edizioneDi(f, key, letta, listFirst = false) {
  const scelta = f.edizioni.get(key);
  const salvata = salvataDi(letta.gioco)?.data?.edizione?.id;
  const noti = [...letta.prodotto.edizioni, ...letta.prodotto.edizioniNote];
  if (listFirst && salvata && noti.some((e) => e.id === salvata)) return salvata;
  if (scelta && noti.some((e) => e.id === scelta)) return scelta;
  if (salvata && noti.some((e) => e.id === salvata)) return salvata;
  const attuale = f.lette.get(f.attuale);
  const nome = attuale && [...attuale.prodotto.edizioni, ...attuale.prodotto.edizioniNote].find((e) => e.id === f.edizioni.get(f.attuale))?.nome;
  return editionFor(letta.prodotto, nome);
}

/**
 * The rows of the price ladder: the platforms read here, with the price for the types
 * pressed, and those of the block not read (`vecchia`: the saved price, when its page did
 * not arrive). Lowest price first. `carico`: the short names of the platforms whose price is
 * on its way (those of the block not read yet, and those asked from «Altre piattaforme»).
 */
function scalaDel(f) {
  const righe = new Map();
  const carico = new Map(f.carico);
  for (const voce of bloccoDel(f)) {
    const key = pageKey(voce.data.pagina);
    if (!key || f.lette.has(key)) continue;
    if (!f.falliti.has(key)) carico.set(key, shortName(voce.data.piattaforma));
    else righe.set(key, { key, voce, nome: shortName(voce.data.piattaforma), migliore: voce.data.migliore ?? null, dati: voce.data, tipi: tipiDellaVoce(voce.data), vecchia: true, arrivo: voce.data.inArrivo === true });
  }
  for (const [key, letta] of f.lette) {
    // A platform in the list has the price of its own edition and types; the others, of the types pressed.
    const salvata = salvataDi(letta.gioco);
    const tipi = salvata ? tipiDellaVoce(salvata.data) : f.tipi ?? ["chiavi"];
    const scelta = sceltaDi(letta.gioco, edizioneDi(f, key, letta, key !== f.attuale), tipi);
    const arrivo = inArrivo(letta.prodotto, scelta.edizione);
    const migliore = migliorOfferta(letta.prodotto, scelta, contesto);
    const ufficiale = prezzoUfficiale(letta.prodotto, scelta, contesto);
    const preferiti = prezziPreferiti(letta.prodotto, scelta, contesto);
    righe.set(key, {
      key, voce: salvata, nome: shortName(letta.gioco.piattaforma), migliore, tipi,
      dati: { migliore, ufficiale, occasione: occasione(null, migliore, ufficiale, preferiti, contesto.soglia, letta.letto) }, vecchia: false, arrivo,
    });
  }
  const prezzo = (r) => r.migliore?.centesimi ?? Infinity;
  return { righe: [...righe.values()].sort((a, b) => prezzo(a) - prezzo(b)), carico };
}

/** The «Conviene» label of a price, next to it (Cala, 04/12/2026), or nothing. */
const worthLabel = (dati) => worthIt(dati)[0] ?? "";
/** The «Conviene» line of a sheet, from worthIt's nodes, or nothing. */
const worthLine = (nodi) => (nodi.length ? el("p", { className: "conviene" }, ...nodi) : "");

/**
 * «Piattaforme»: the other platforms of the open game, lowest price first, under the big
 * price; touching one shows it in the big price. The one in the big price (`f.attuale`) is
 * not here. The platforms of the list on their way share one row at the end, with the loading
 * sign; then «Nel totale della lista». Nothing when there is nothing to compare.
 */
function nodiScala(f) {
  const { righe: tutte, carico: tutteInCarico } = scalaDel(f);
  const righe = tutte.filter((r) => r.key !== f.attuale);
  // Only the platforms of the list: the chips say by themselves when their prices are on the way.
  const inLista = bloccoDel(f);
  const delBlocco = blockKeys(f, inLista);
  const carico = [...tutteInCarico].filter(([key]) => key !== f.attuale && delBlocco.has(key));
  // The cost of the list counts one platform of the game (costo.js): which one, here.
  const contato = inLista.length > 1 ? counted(inLista) : null;
  // With no price on any platform the game adds nothing: no platform is «Nel totale».
  const conta = priced(contato?.voce) ? contato : null;
  const gradini = righe.map((r) => {
    const gradino = bottone("gradino", "", () => (f.lette.has(r.key) ? mostraPiattaforma(f, r.key) : apriPiattaforma(f, giocoDaDocumento(r.voce.data))), {
      fuoco: `piattaforma:${r.key}|`,
    });
    gradino.append(
      el("span", { className: "nome", textContent: r.nome }),
      // Types other than those pressed, in small next to the price.
      el("span", { className: "cifra-gradino" },
        el("b", { textContent: r.migliore ? prezzoTesto(r.migliore.centesimi) : r.arrivo ? "In arrivo" : "Nessuna offerta" }),
        sameTypes(r.tipi, f.tipi ?? ["chiavi"]) ? "" : el("small", { className: "tipi-riga", textContent: typesLabel(r.tipi) })),
      el("span", { className: "segni" },
        r.vecchia ? "" : worthLabel(r.dati),
        r.migliore && r.arrivo ? labelArrivo() : "",
        r.voce ? el("em", { className: "etichetta", textContent: "In lista" }) : "",
        r.voce && r.voce.id === conta?.voce.id ? el("em", { className: "etichetta nel-totale", textContent: "Nel totale" }) : "",
        r.voce && r.voce.id === conta?.attesa?.id ? el("em", { className: "etichetta nel-totale", textContent: "Scelta, senza prezzo" }) : "",
        r.vecchia ? el("em", { className: "etichetta attivazione da-verificare", textContent: "Prezzo salvato" }) : ""));
    return el("li", {}, gradino);
  });
  if (carico.length) gradini.push(el("li", { className: "carico" }, el("span", { className: "simbolo" }), el("span", { textContent: `Carico ${joinWords(carico.map(([, nome]) => nome))}…` })));
  return [
    gradini.length ? el("h2", { textContent: "Piattaforme" }) : "",
    gradini.length ? el("ul", { className: "scala" }, ...gradini) : "",
    contato ? sceltaTotale(f, inLista, contato) : "",
  ];
}

/** The platforms of the site's row not read here and not in the list: the «Altre piattaforme» chips. */
function altrePiattaforme(f) {
  const delBlocco = blockKeys(f);
  return f.riga.filter((p) => {
    const key = pageKey(p.pagina);
    return key && !f.lette.has(key) && !delBlocco.has(key);
  });
}

/**
 * «Altre piattaforme», under the cover: one chip per platform not read yet. A pressed chip
 * joins the queue of the sheet (gettoni.js); `drawChipState` draws its state.
 */
function chipNodes(f) {
  const altre = altrePiattaforme(f);
  if (!altre.length) return "";
  const chips = altre.map((p) => {
    const key = pageKey(p.pagina);
    const chip = bottone("gettone", "", () => pressChip(f, key, p.breve), { fuoco: `altra:${p.id}|`, etichetta: `Mostra i prezzi per ${p.breve}` });
    chip.dataset.gettone = key;
    // The trail turns on the border while the request waits for its turn, and the seconds
    // left show with reduced motion: both only for the eye (the region #waiting says it once).
    const trail = el("span", { className: "scia" });
    const seconds = el("span", { className: "secondi" });
    for (const node of [trail, seconds]) node.setAttribute("aria-hidden", "true");
    chip.append(trail, el("span", { className: "testo", textContent: p.breve }), seconds);
    return chip;
  });
  const group = el("div", { className: "tipi altre", role: "group" }, el("span", { id: "altre-titolo", textContent: "Altre piattaforme" }), el("div", {}, ...chips));
  group.setAttribute("aria-labelledby", "altre-titolo");
  return group;
}

/** A chip pressed: in the queue, or out of it. The first of a new queue is the one wanted in the big price. */
function pressChip(f, key, name) {
  const before = f.chips.first();
  const queued = f.chips.press(key);
  const after = f.chips.first();
  // The first changed (a new queue, or the first taken out): the big price follows it, unless
  // the user chose another platform, edition or types meanwhile.
  if (after !== before && (before === null || f.voluta === before)) f.voluta = after;
  announceChip(f, queued ? `${name} in coda.` : `${name} tolto dalla coda.`, true);
}

// Redraws the seconds of the waiting chips (reduced motion, forced colours) until none waits.
let chipTimer = null;

/**
 * The state of the chips in `root` (the sheet on screen, or a box not on screen yet), changed
 * in place (a new element would start the trail again): pressed while queued or being read,
 * the trail while waiting, the seconds left.
 */
function drawChipState(f, root = vista) {
  let waiting = false;
  for (const chip of root.querySelectorAll("[data-gettone]")) {
    const key = chip.dataset.gettone;
    const state = f.chips.state(key);
    chip.setAttribute("aria-pressed", String(state !== null));
    chip.classList.toggle("attesa", state === "waiting");
    const s = f.chips.seconds(key);
    // Every 250 ms, but the seconds change once a second: write only a new text.
    const text = s ? ` · ${s} s` : "";
    const secs = chip.querySelector(".secondi");
    if (secs.textContent !== text) secs.textContent = text;
    waiting ||= state === "waiting";
  }
  if (waiting && !chipTimer) {
    chipTimer = setInterval(() => (foglio === f ? drawChipState(f) : stopChipTimer()), 250);
  } else if (!waiting) stopChipTimer();
}

function stopChipTimer() {
  clearInterval(chipTimer);
  chipTimer = null;
}

/**
 * Draws the chips in `box` again only when the platforms change (a new chip would start the
 * trail again), then their state. If the chip with the focus goes away, the focus moves to
 * the chip after it, else to the one before, else to the big price.
 */
function drawChips(box, f) {
  const keys = altrePiattaforme(f).map((p) => pageKey(p.pagina));
  if (box.dataset.chiavi !== keys.join(" ")) {
    const active = document.activeElement;
    let next = active?.dataset?.fuoco;
    if (active?.dataset?.gettone && !keys.includes(active.dataset.gettone)) {
      const neighbours = [...box.querySelectorAll("[data-gettone]")];
      const i = neighbours.indexOf(active);
      const remaining = [...neighbours.slice(i + 1), ...neighbours.slice(0, i).reverse()].find((g) => keys.includes(g.dataset.gettone));
      next = remaining?.dataset.fuoco ?? "prezzo";
    }
    const inside = box.contains(active);
    box.replaceChildren(chipNodes(f));
    box.dataset.chiavi = keys.join(" ");
    if (inside && next) conFuoco(next)?.focus();
  }
  drawChipState(f, box);
}

/**
 * «Nel totale della lista»: which platform of the game counts in the cost of the list. The
 * cheapest, by default, or one Cala chooses; choosing again moves `conta` (costo.js).
 */
function sceltaTotale(f, inLista, contato) {
  const piu = (v) => shortName(v.data.piattaforma);
  const scelta = el("select", {},
    el("option", { value: "", textContent: contato.scelta || !priced(contato.voce) ? "La più economica" : `La più economica (ora ${piu(contato.voce)})` }),
    ...inLista.map((v) => el("option", { value: v.id, textContent: piu(v) })));
  const scelto = contato.scelta ? contato.voce : contato.attesa;
  scelta.value = scelto?.id ?? "";
  scelta.dataset.fuoco = "nel-totale";
  scelta.addEventListener("change", async () => {
    const id = scelta.value || null;
    try {
      // The game's entries as stored now, not as the list in memory has them: a price refresh
      // or another device may have written meanwhile.
      const voci = (await Promise.all(bloccoDel(f).map((v) => desideri.get(v.id)))).filter(Boolean);
      for (const { id: doc, data } of choose(voci, id)) await desideri.put(doc, data);
      const ora = voci.find((v) => v.id === id);
      if (foglio === f) avvisa(ora ? `Nel totale della lista ora conta ${piu(ora)}.` : "Nel totale della lista ora conta la piattaforma più economica.");
    } catch (errore) {
      if (foglio === f) avvisa(`La lista non è stata salvata: ${errore.message}`, true);
    }
  });
  const etichetta = el("label", { className: "nel-totale-scelta" }, "Nel totale della lista ", scelta);
  if (!contato.attesa) return etichetta;
  // The chosen platform has no price now: another counts until it has one again.
  return el("div", {}, etichetta, el("p", { className: "nota nel-totale-nota",
    textContent: `${piu(contato.attesa)} ora non ha un prezzo: nel totale conta ${piu(contato.voce)}, finché ${piu(contato.attesa)} non ne ha di nuovo uno.` }));
}

/**
 * Shows a platform already read in the big price, with the focus on the price (its row goes
 * away) or on `fuoco` (`null`: where it is); one without offers stays in «Piattaforme»
 * («Nessuna offerta»), and the sheet says so.
 */
function mostraPiattaforma(f, key, fuoco = "prezzo") {
  f.voluta = key;
  const letta = f.lette.get(key);
  if (foglio !== f || !letta) return;
  if (letta.prodotto.edizioni.length) mostraScheda(f, key, fuoco);
  else avvisa(`Al momento «${f.titolo}» per ${shortName(letta.gioco.piattaforma)} non ha offerte.`);
}

/** Reads another platform for the sheet and shows it when it arrives, unless another was chosen meanwhile. */
async function apriPiattaforma(f, gioco) {
  const key = pageKey(gioco.pagina);
  f.voluta = key;
  announceWait(`Leggo i prezzi per ${shortName(gioco.piattaforma)}…`);
  try {
    await leggiPiattaforma(f, gioco);
    if (f.voluta === key) mostraPiattaforma(f, key);
  } catch (errore) {
    if (foglio === f) avvisa(`${shortName(gioco.piattaforma)}: ${errore.message}`, true);
  }
}

/**
 * Draws the sheet of the open game, with the platform `key` (a page read) in the big price.
 * `fuoco`: where the focus goes after drawing («titolo» at the opening, «edizione» after
 * changing it; `null`: nowhere new). `tipi`: the offer types pressed before this drawing, if any.
 */
function mostraScheda(f, key, fuoco = "titolo", tipi = null) {
  const { gioco, prodotto, letto } = f.lette.get(key);
  // The edition before `attuale` changes: another platform takes the name of the one shown.
  let edizione = edizioneDi(f, key, f.lette.get(key));
  // An edition in the list that is no longer on sale: the sheet shows another (as before 1.2.0).
  if (!prodotto.edizioni.some((e) => e.id === edizione)) edizione = edizionePredefinita(prodotto);
  f.attuale = key;
  f.edizioni.set(key, edizione);
  // The entries of this platform in the list (two editions only after offline devices) and
  // the one the sheet follows: that of the edition shown, else the first.
  const salvate = () => savedOf(gioco);
  const voce = () => {
    const these = salvate();
    return these.find((v) => v.data.edizione?.id === edizione) ?? these[0] ?? null;
  };
  const breve = shortName(gioco.piattaforma);
  // The types pressed hold for this platform (Cala, 08/12/2026): those given (a chip, the
  // edition menu), else its saved ones if it is in the list, else those pressed before that
  // this edition sells, else the keys (or the first type on sale).
  const dellEdizione = altriPrezzi(prodotto, edizione);
  const inVendita = typesWithOffers(dellEdizione);
  const prima = (f.tipi ?? []).filter((id) => inVendita.includes(id));
  const followed = voce();
  const premuti = tipi?.length ? tipi : followed ? tipiDellaVoce(followed.data) : prima.length ? prima : defaultTypes(dellEdizione);
  const scelta = sceltaDi(gioco, edizione, premuti);
  // Cleaned (sceltaDi): the rows of «Piattaforme» compare them with their own types.
  f.tipi = scelta.tipi;
  const ridisegnata = (dove, altri = premuti, altraEdizione = edizione) => {
    f.edizioni.set(key, altraEdizione);
    // Another edition or other types are a choice of the user: a chip that arrives later
    // joins «Piattaforme» and does not change the page.
    f.voluta = key;
    mostraScheda(f, key, dove, altri);
  };

  const migliore = migliorOfferta(prodotto, scelta, contesto);
  const ufficiale = prezzoUfficiale(prodotto, scelta, contesto);
  const preferiti = prezziPreferiti(prodotto, scelta, contesto);
  const tutte = seguite(prodotto, scelta);
  // The edition is not out yet (a placeholder of the site): said next to the price, or instead of it.
  const arrivo = inArrivo(prodotto, edizione);

  const torna = bottoneIndietro(f);
  const testata = sheetHeader(f.titolo, f.copertina, descrizione(gioco));
  const chipBox = el("div");
  drawChips(chipBox, f);

  // Under the big price «Piattaforme», then «Nel totale della lista», then the buttons, then
  // the offer types (Cala, 09/12/2026): the order of the page is the order seen.
  const scala = el("section", { className: "piattaforme" });
  const totalBox = el("div");
  const disegnaScala = () => {
    const [title, rows, choice] = nodiScala(f);
    scala.replaceChildren(title, rows);
    totalBox.replaceChildren(choice);
  };
  disegnaScala();

  // The menu only changes what the sheet shows (Cala, 08/12/2026): with another edition than
  // the one in the list, «Aggiorna la lista» under the price puts it there (one edition per platform).
  const shown = prodotto.edizioni.find((e) => e.id === edizione);
  const selezione = el("select", {}, ...prodotto.edizioni.map((e) => el("option", { value: e.id, textContent: e.nome, selected: e.id === edizione })));
  selezione.dataset.fuoco = "edizione";
  selezione.addEventListener("change", () => {
    const altra = selezione.value;
    // A platform in the list keeps its types; otherwise the types pressed here that the edition sells.
    if (voce()) return ridisegnata("edizione", premuti, altra);
    const vende = typesWithOffers(altriPrezzi(prodotto, altra));
    ridisegnata("edizione", premuti.filter((id) => vende.includes(id)), altra);
  });
  // «Edizione in lista» or «Edizione»: written with the buttons for the list (disegnaPerLaLista).
  const editionLabel = document.createTextNode("");
  const edizioni = el("label", { className: "edizione" }, editionLabel, selezione);

  // The offer types: one button for each type on sale in this edition (and for those
  // pressed), more than one at a time. They are the filter of the price and of the other
  // prices, and what the block of the list follows. One always stays pressed.
  const gettoni = FILTERS.filter((t) => inVendita.includes(t.id) || premuti.includes(t.id)).map((t) => {
    const premuto = premuti.includes(t.id);
    const gettone = bottone("gettone", t.label, () => {
      const altri = premuto ? premuti.filter((id) => id !== t.id) : [...premuti, t.id];
      if (altri.length) ridisegnata(`tipo:${t.id}`, altri);
    }, { fuoco: `tipo:${t.id}` });
    gettone.setAttribute("aria-pressed", String(premuto));
    return gettone;
  });
  const tipiOfferta = el("div", { className: "tipi", role: "group" }, el("span", { id: "tipi-titolo", textContent: "Tipi di offerta" }), el("div", {}, ...gettoni));
  tipiOfferta.setAttribute("aria-labelledby", "tipi-titolo");

  const azioni = el("div", { className: "azioni" });
  const prezzo = el("section", { className: "prezzo" });
  const chiConviene = worthIt({ occasione: occasione(null, migliore, ufficiale, preferiti, contesto.soglia, letto), migliore, ufficiale });
  // A PC store the user crossed out, or left without a tick while others have one.
  const nonScelto = !ufficiale && tutte.some((o) => officialId(o, scelta.piattaforma, contesto.paese) !== null && !counts(o, scelta, contesto));
  if (migliore) {
    azioni.append(bottone("pieno", "Apri l'offerta", () => apriNelBrowser(linkOfferta(migliore))));
    prezzo.append(
      ...priceLines(migliore, ...useLabels(migliore, statoOfferta(migliore, contesto.paese), linguaOfferta(migliore)), ...(arrivo ? [labelArrivo()] : [])),
      confronto(migliore, ufficiale, nonScelto),
      worthLine(chiConviene));
  } else if (arrivo && !dellEdizione.length) {
    // Only placeholders: no shop gives a price yet (Cala, 09/12/2026).
    const nota = el("p", { className: "nota", textContent: "In arrivo: nessun negozio dà ancora un prezzo per questa edizione.", tabIndex: -1 });
    nota.dataset.fuoco = "prezzo";
    prezzo.append(nota);
  } else {
    // Senza i negozi evitati o ignorati ci sarebbe un'offerta utilizzabile? Allora il motivo sono quelli.
    // «Potresti usare», non «si attivano»: tra quelle può essercene una dalla regione non chiara.
    const perINegozi = tutte.some((o) => statoOfferta(o, contesto.paese) !== "no");
    const [una, le] = onlyKeys(scelta.tipi) ? ["Nessuna chiave", "Le chiavi"] : ["Nessuna offerta", "Le offerte"];
    const motivo = !tutte.length
      ? `${una} in vendita per questa edizione.`
      : perINegozi
        ? `${le} che potresti usare ${nelPaese(contesto.paese)} sono solo di negozi che eviti.`
        : onlyKeys(scelta.tipi)
          ? `Nessuna chiave di questa edizione si attiva ${nelPaese(contesto.paese)}.`
          : `Nessuna offerta di questa edizione si può usare ${nelPaese(contesto.paese)}.`;
    const nota = el("p", { className: "nota", textContent: tutte.length ? `${motivo} Guarda gli altri prezzi qui sotto.` : motivo, tabIndex: -1 });
    nota.dataset.fuoco = "prezzo";
    prezzo.append(nota, arrivo ? el("p", { className: "stato-chiave" }, labelArrivo()) : "", confronto(migliore, ufficiale, nonScelto));
  }

  // L'utente può aver cambiato vista mentre una domanda era aperta: la scheda si ridisegna, e
  // il messaggio di stato si tocca, solo se si sta ancora guardando questo gioco in questa edizione.
  const questa = `${gioco.pagina}#${edizione}`;
  schedaAperta = questa;
  const ancoraQui = () => document.body.dataset.vista === "scheda" && foglio === f && schedaAperta === questa;

  // Evitare un negozio: lo ricorda l'app, tra le impostazioni della skill (la x su quel
  // negozio in «Negozi»). La scheda si ricalcola sui prezzi già letti (e con loro le voci delle
  // pagine lette qui), il resto della lista si riallinea.
  const evita = async (idNegozio, negozio) => {
    try {
      // Si riparte dai segni come sono adesso nell'app, non dalla copia letta all'apertura.
      usaImpostazioni(await personal.settings.get());
      if (contesto.segni[idNegozio] !== "no") {
        usaImpostazioni(await personal.settings.set("negozi", { ...contesto.segni, [idNegozio]: "no" }));
      }
    } catch (errore) {
      throw new Error(`Non sono riuscito a evitare ${negozio}: ${errore.message}`);
    }
    if (ancoraQui()) ridisegnata("lista");
    for (const letta of f.lette.values()) await aggiornatore.registra(letta.gioco.pagina, letta.prodotto);
    allineaLista();
  };

  /** La domanda di un avviso, con i suoi bottoni. L'ultimo è sempre quello che non cambia nulla. */
  const chiedi = (conferma) =>
    chiediConferma(conferma.testo, conferma.tipo === "da-verificare"
      ? [[`Evita ${conferma.negozio}`, "evita", "pieno"], ["Tienilo", "tieni", "contorno"], ["Annulla", null, "quieto"]]
      : [["Aggiungi lo stesso", "aggiungi", "pieno"], ["Annulla", null, "quieto"]]);

  // Adds to the list, or puts in it what the sheet shows (the edition and the types pressed:
  // «Aggiorna la lista»): first the warnings (avvisi.js), then the entry, which carries the
  // prices just read and holds for who buys at that moment. Only this platform: the others
  // keep their types (Cala, 08/12/2026). Its other entries go, `conta` stays if one had it, and
  // the date of adding is kept. `done`: what the announcement says after it.
  const aggiungi = async (done) => {
    const { aggiungere, nota } = await percorsoAggiunta(prodotto, scelta, { contesto: () => contesto, chiedi, evita });
    if (!aggiungere) return;
    const blocco = bloccoDel(f);
    const gruppo = blocco.length ? groupOf(blocco[0].data) : null;
    const presenti = salvate();
    const prima = presenti.find((v) => isChosen(v.data)) ?? voce();
    // A platform of a game already in the list takes the game's title (the site may write
    // «Elden Ring PS5»): the row keeps its name whichever platform stays first.
    const documento = documentoDesiderio({ ...gioco, titolo: f.titolo, gruppo }, prodotto, scelta, letto, contesto, prima?.data ?? null);
    await salvaVoce(documento.id, documento.dati, prima?.id ?? documento.id);
    await Promise.all(presenti.filter((v) => v.id !== documento.id).map((v) => desideri.delete(v.id)));
    // A game new to the list has the cover of this platform, whichever the sheet opened on.
    if (!blocco.length) setSheetCover(f, coverKey(documento.dati));
    // The cover the sheet has (the search's, or one it asked for) goes with the game, before
    // the buttons come back; without one, it is asked for.
    if (!(await keepSheetCover(f).catch(() => true))) askSheetCover(f);
    if (ancoraQui()) avvisa([nota, done].filter(Boolean).join(" "));
  };

  // The buttons for the list say what goes in: «Aggiungi chiavi e dischi alla lista», or the
  // platform when the game is already in the list on another one; for a platform already
  // there, «Togli dalla lista» and, when the edition shown or the types pressed differ from
  // the saved ones, a note with what the list has and «Aggiorna la lista».
  const perLaLista = el("div", { className: "per-la-lista" });
  // «In lista per PS5 hai Standard.»: on its own line before the buttons, in the page too.
  const notaLista = el("div", { className: "nota-lista" });
  // A write of the list in progress (`f.busy`, kept by the sheet drawn again): the list changes
  // before it ends (a new id is written before the old one goes), and the buttons drawn
  // meanwhile, here or in a sheet drawn again, must stay off too.
  const buttonsOff = () => {
    for (const b of vista.querySelectorAll(".per-la-lista button")) b.disabled = Boolean(f.busy);
  };
  const occupata = async (lavoro) => {
    if (f.busy) return;
    const premuto = document.activeElement?.dataset?.fuoco;
    // Un secondo tocco mentre il primo è in corso non deve rifare la stessa cosa.
    f.busy = true;
    buttonsOff();
    try {
      await lavoro();
    } catch (errore) {
      // «Evita» che non riesce ha già il suo messaggio; il resto sono scritture della lista.
      avvisa(errore.message.startsWith("Non sono riuscito a evitare") ? errore.message : `La lista non è stata salvata: ${errore.message}`, true);
    } finally {
      f.busy = false;
      buttonsOff();
      // A question closed, or a button gone, leaves the focus nowhere: back on the button
      // that was pressed, or on the one that took its place.
      if (premuto && ancoraQui() && document.activeElement === document.body) (conFuoco(premuto) ?? conFuoco("lista"))?.focus();
    }
  };
  const cosa = typesLabel(scelta.tipi);
  const disegnaPerLaLista = () => {
    const presenti = salvate();
    const altrePiattaforme = bloccoDel(f).some((v) => v.data?.prodotto !== gioco.id);
    const inLista = listEdition({
      saved: presenti.map((v) => ({ edizione: v.data.edizione, tipi: tipiDellaVoce(v.data) })),
      shown, types: scelta.tipi, platform: breve, others: altrePiattaforme,
    });
    editionLabel.data = `${inLista.label} `;
    notaLista.replaceChildren(presenti.length && inLista.note ? el("p", { className: "nota", id: "nota-lista", textContent: inLista.note }) : "");
    if (!presenti.length) {
      perLaLista.replaceChildren(bottone("contorno", altrePiattaforme ? `Aggiungi ${breve} alla lista` : `Aggiungi ${cosa} alla lista`, () => occupata(aggiungi), { fuoco: "lista" }));
    } else {
      // At most one button next to «Togli»: «Aggiorna la lista» puts in the list what the sheet
      // shows, edition and types (listEdition); once saved it goes, and the focus with it to «Togli».
      // The note says what «Aggiorna la lista» replaces: the button points to it, for who hears it.
      const put = inLista.put ? bottone("contorno", inLista.put, () => occupata(() => aggiungi(inLista.done)), { fuoco: "aggiorna" }) : "";
      if (put) put.setAttribute("aria-describedby", "nota-lista");
      perLaLista.replaceChildren(
        put,
        bottone("contorno", inLista.remove, () => occupata(() => togliConAnnulla(presenti, {
          titolo: presenti[0]?.data.titolo ?? gioco.titolo, piattaforma: altrePiattaforme ? breve : null, chiave: null, posto: null,
        })), { fuoco: "lista" }));
    }
    buttonsOff();
  };
  disegnaPerLaLista();
  azioni.append(perLaLista);

  const elenco = el("ul", { className: "prezzi", id: "altri-prezzi", hidden: Boolean(migliore) }, ...tutte.map((o) => rigaPrezzo(o, scelta)));
  const etichettaElenco = () => (elenco.hidden ? `Mostra gli altri prezzi (${tutte.length})` : "Nascondi gli altri prezzi");
  const mostra = bottone("quieto", etichettaElenco(), () => {
    elenco.hidden = !elenco.hidden;
    mostra.setAttribute("aria-expanded", String(!elenco.hidden));
    mostra.textContent = etichettaElenco();
  });
  mostra.setAttribute("aria-controls", elenco.id);
  mostra.setAttribute("aria-expanded", String(!elenco.hidden));

  // The user chose (30/11/2026) not to show «Prezzi letti alle…» here: the README says the
  // prices are a snapshot. The site's page stays one tap away.
  const fotografia = el("p", { className: "nota" },
    bottone("quieto", "Apri la pagina su Allkeyshop", () => apriNelBrowser(gioco.pagina)));

  cambiaVista("scheda", () => {
    // Whoever was on a button that goes away («Aggiorna la lista», once saved) moves on to the one that stays.
    const dentro = perLaLista.contains(document.activeElement);
    conIlFuoco(disegnaPerLaLista);
    if (dentro && !perLaLista.contains(document.activeElement)) conFuoco("lista")?.focus();
    // A platform that arrives, or leaves the list, moves the ladder: the focus stays on its row.
    conIlFuoco(disegnaScala);
    drawChips(chipBox, f);
  });
  vista.replaceChildren(el("article", { className: "scheda" },
    torna, testata, chipBox, prodotto.edizioni.length > 1 ? edizioni : "", prezzo, scala, totalBox, notaLista, azioni,
    gettoni.length > 1 ? tipiOfferta : "", tutte.length ? mostra : "", elenco, fotografia));
  // A key no longer in the new sheet («Mostra gli altri prezzi» has none): the big price.
  if (fuoco) (conFuoco(fuoco) ?? conFuoco("prezzo"))?.focus();
}

// Il gioco e l'edizione della scheda che si sta guardando (vedi `ancoraQui` in `mostraScheda`).
let schedaAperta = null;
// How to leave the game sheet on screen: back where it was opened from (onBack, Esc).
let ritornoScheda = null;

/**
 * Back from a game sheet: to where it was opened from, with the focus on that game. The
 * button is there only for apps without onBack.
 */
function bottoneIndietro(f) {
  ritornoScheda = () => {
    f.indietro();
    // The first key still on the page: a price button may be gone with its platform.
    [f.ritorno].flat().map(conFuoco).find(Boolean)?.focus();
  };
  return conOnBack ? "" : bottone("quieto", "Indietro", ritornoScheda, { fuoco: "indietro" });
}

/**
 * The sheet of a game in the list, drawn at once from its saved document while the fresh
 * page is on its way (saved.js): the platforms on their way, the price block as it was
 * saved, no actions yet. Returns `failed`, which says on the sheet that the fresh prices did
 * not arrive.
 */
function showSaved(f, gioco, dati) {
  const sheet = savedSheet(dati, contesto);
  const header = sheetHeader(sheet.title, f.copertina, descrizione(gioco), `Edizione ${sheet.edition}`);
  // The saved platform is the one in the big price: «Piattaforme» shows the others.
  f.attuale = pageKey(gioco.pagina);
  const scala = el("section", { className: "piattaforme" }, ...nodiScala(f));

  // Prices computed for another country or with other marks on the shops: price and source
  // only, without the comparison, as the list row does.
  const price = el("section", { className: "prezzo" });
  const labels = sheet.stale
    ? [el("em", { className: "etichetta", textContent: sheet.stale })]
    : sheet.best ? useLabels(sheet.best, sheet.activation, sheet.best.lingua) : [];
  const worth = sheet.stale ? [] : worthIt(dati);
  if (sheet.best) {
    price.append(...priceLines(sheet.best, ...labels, ...(dati.inArrivo === true ? [labelArrivo()] : [])), sheet.stale ? "" : confronto(sheet.best, sheet.official),
      worthLine(worth));
  } else {
    price.append(el("p", { className: "nota", textContent: dati.inArrivo === true ? "In arrivo." : `${noKeyText(sheet.stale, tipiDellaVoce(dati))}.` }), labels.length ? el("p", { className: "stato-chiave" }, ...labels) : "");
  }

  const readAt = quando(sheet.readAt);
  // Empty while the fresh prices arrive (at most the 5 seconds of the queue): it says only
  // why they are missing, if they do not arrive.
  const note = el("p", { className: "nota", hidden: true });
  // A late answer for a sheet opened before must not draw over this one (see `ancoraQui`).
  schedaAperta = null;
  cambiaVista("scheda", () => scala.replaceChildren(...nodiScala(f)));
  vista.replaceChildren(el("article", { className: "scheda" }, bottoneIndietro(f), header, price, scala, note));
  conFuoco("titolo")?.focus();
  return {
    /** Says on the sheet why the fresh prices are missing; «Riprova» only when trying again can help. */
    failed(error, retry) {
      const sentence = /[.!?]$/.test(error.message) ? error.message : `${error.message}.`;
      note.hidden = false;
      if (error.soloQuestaPagina || error.noOffers) {
        note.replaceChildren(`${sentence} I prezzi qui sopra sono quelli salvati ${readAt}.`);
      } else {
        note.replaceChildren(`Non ho potuto leggere i prezzi di adesso: ${sentence} Questi sono di ${readAt}. `,
          bottone("quieto", "Riprova", retry, { fuoco: "riprova" }));
      }
    },
  };
}

/** The list's current document for a saved entry: it may have been updated since it was opened. */
const latestSaved = (dati) =>
  lista.find((v) => v.data?.pagina === dati.pagina && v.data?.edizione?.id === dati.edizione?.id)?.data ?? dati;

/**
 * Opens a game's sheet by reading its page, then the pages of its other platforms in the
 * list. `salvato`: the list document, when the game comes from the list; the sheet shows it
 * at once while the page arrives. `ritorno`: the focus key of the row it was opened from, or a
 * list of keys, the first still on the page taking the focus back.
 */
function apriScheda(gioco, indietro, edizioneVoluta = null, salvato = null, ritorno = `apri:${gioco.pagina}`) {
  const f = nuovoFoglio(gioco, indietro, ritorno);
  leaveSheet();
  foglio = f;
  return chiedi(`Leggo i prezzi di «${gioco.titolo}»…`, async (attuale) => {
    const saved = salvato ? showSaved(f, gioco, salvato) : null;
    try {
      // From the results nothing is on screen while the turn comes: the countdown says how
      // long. If the app's pace refuses the request, it starts again from the app's time
      // and the request is made once more by itself.
      const counting = (ms) => !saved && attuale() && ms >= 500 && startCountdown(gioco.titolo, ms);
      counting(await coda.userWait());
      const letta = await leggiPiattaforma(f, gioco, { onWait: counting, utile: () => foglio === f && attuale() });
      if (!letta || !attuale() || foglio !== f) return;
      const { prodotto } = letta;
      // From the results, the game's platforms already in the list are known only now, from
      // the «Platforms» row of the page: the sheet takes the title and the cover of their row.
      const blocco = bloccoDel(f);
      if (blocco.length) {
        const primo = addedFirst(blocco).data;
        f.titolo = primo.titolo;
        if (setSheetCover(f, coverKey(primo))) askSheetCover(f);
      }
      const key = pageKey(gioco.pagina);
      const edizione = prodotto.edizioni.some((e) => e.id === edizioneVoluta) ? edizioneVoluta : edizionePredefinita(prodotto);
      if (!edizione) throw Object.assign(new Error(`Al momento «${gioco.titolo}» non ha offerte.`), { noOffers: true });
      f.edizioni.set(key, edizione);
      // Whoever waited on the saved sheet's «Indietro» stays there.
      const fuoco = document.activeElement?.dataset?.fuoco === "indietro" ? "indietro" : "titolo";
      mostraScheda(f, key, fuoco);
      avvisa(edizioneVoluta && edizione !== edizioneVoluta ? "L'edizione che avevi in lista non ha offerte in questo momento: ecco un'altra edizione." : "");
      // The other platforms of the game in the list: read too, so the ladder has fresh prices.
      for (const voce of bloccoDel(f)) {
        if (pageKey(voce.data.pagina) !== key) leggiPiattaforma(f, giocoDaDocumento(voce.data)).catch(() => {});
      }
    } catch (errore) {
      // The other platforms are read only after this page: without it, the ladder shows their
      // saved prices («Prezzo salvato») instead of waiting for them.
      for (const voce of bloccoDel(f)) {
        const altra = pageKey(voce.data.pagina);
        if (altra && !f.lette.has(altra) && !f.carico.has(altra)) f.falliti.set(altra, errore.message);
      }
      if (foglio === f) ridisegna();
      if (saved && attuale()) saved.failed(errore, () => apriScheda(gioco, indietro, edizioneVoluta, latestSaved(salvato), ritorno));
      throw errore;
    } finally {
      if (attuale()) stopCountdown();
    }
  });
}

// ---- La lista ---------------------------------------------------------------

/** Aggiorna i prezzi e ridisegna quando parte e quando finisce. */
function aggiorna(lavoro) {
  lavoro.then(() => ridisegna());
  ridisegna();
}


/**
 * Where the seal of the deal goes for an entry: after the official store in «N% in meno di …»
 * when that store is the one worth it and the line is there; otherwise after the shop's name in
 * the sentence under the title. Once per platform (Cala, 09/12/2026).
 */
function sealInSaving(data) {
  if (!convieneOra(data) || data.occasione?.chi !== "ufficiale") return false;
  const r = risparmio(data.migliore, data.ufficiale);
  return Boolean(r && r.centesimi > 0 && data.occasione.negozio === data.ufficiale?.negozio);
}

/** The focus key of a price of the list that opens its platform: the sheet comes back to it. */
const fuocoPrezzo = (voce) => `apri:prezzo:${voce.id}|`;

/** The name of a platform beside its price: the one shown (misuraNomi) and the full one for readers. */
function nomePiattaforma(piattaforma) {
  const nomi = shortNames(piattaforma);
  // The visible name is the one misuraNomi picks; the full one is always there for the readers.
  const nome = el("span", { className: "nome", textContent: nomi[0] });
  nome.setAttribute("aria-hidden", "true");
  nome.dataset.nomi = JSON.stringify(nomi);
  return [nome, el("span", { className: "solo-lettori", textContent: shortName(piattaforma) })];
}

/**
 * The prices of a block in the list row, in a column on the right: one per platform, the
 * lowest first and bigger, each with its shop, «N% in meno di …» and its labels under it
 * (activation, language, «In arrivo», «da riaggiornare»); with one platform the bar of the
 * saving too. Every price is a button that opens the sheet on its platform
 * (Cala, 09/12/2026; with one platform too), named with the game (`titolo`), and the one that counts in the cost of the
 * list says so (costo.js, `contato`).
 */
function prezziDelBlocco(voci, contato, titolo, fuoco) {
  const piu = voci.length > 1;
  const colonna = el("div", { className: piu ? "prezzo-riga scala-riga" : "prezzo-riga" });
  for (const [i, voce] of voci.entries()) {
    const { data } = voce;
    const stale = vecchia(data);
    const arrivo = data.inArrivo === true;
    const classe = i === 0 ? "piattaforma-prezzo primo" : "piattaforma-prezzo";
    // A button holds only spans: the CSS lays them out as lines.
    const blocco = bottone(classe, "", () => apriScheda(giocoDaDocumento(data), apriLista, data.edizione.id, data,
      [fuocoPrezzo(voce), fuoco]), { fuoco: fuocoPrezzo(voce) });
    blocco.append(el("span", { className: "solo-lettori", textContent: `${titolo}, ` }));
    if (!piu && !data.migliore) {
      blocco.append(el("span", { className: "nota-prezzo", textContent: arrivo ? "In arrivo" : noKeyText(stale, tipiDellaVoce(data)) }));
      if (stale) blocco.append(el("span", { className: "segni" }, el("span", { className: "da-rileggere", textContent: stale })));
      colonna.append(blocco);
      continue;
    }
    blocco.append(el("span", { className: "cifra-riga" }, el("span", { className: "valore" },
      ...(piu ? nomePiattaforma(data.piattaforma) : []),
      data.migliore
        ? el("b", { textContent: prezzoTesto(data.migliore.centesimi) })
        : el("span", { className: "senza", textContent: arrivo ? "In arrivo" : "nessuna offerta" }))));
    if (data.migliore) {
      blocco.append(el("span", { className: "negozio", textContent: data.migliore.negozio }));
      const r = risparmio(data.migliore, data.ufficiale);
      if (r && r.centesimi > 0) {
        if (!piu) {
          // Only in a row of one platform; spans only, as it is inside a button.
          const barra = el("span", { className: "barra" }, el("span", { className: "barra-piena" }));
          barra.firstChild.style.width = `${100 - r.percento}%`;
          blocco.append(barra);
        }
        blocco.append(el("span", { className: "negozio" }, `${r.percento}% in meno di `,
          sealInSaving(data) ? sigillo(data.ufficiale.negozio) : data.ufficiale.negozio));
      }
    }
    if (contato?.voce.id === voce.id) {
      const testo = contato.attesa ? `Nel totale al posto di ${shortName(contato.attesa.data.piattaforma)}` : contato.scelta ? "Nel totale, scelta tua" : "Nel totale";
      blocco.append(el("span", { className: contato.scelta ? "nel-totale scelta" : "nel-totale", textContent: testo }));
    } else if (contato?.attesa?.id === voce.id) {
      // The choice stays: it counts again as soon as this platform has a price.
      blocco.append(el("span", { className: "nel-totale scelta", textContent: "Scelta tua, ora senza prezzo" }));
    }
    // Until an entry is read again for this country and these marks, its prices say nothing on the activation.
    const segni = stale ? [el("span", { className: "da-rileggere", textContent: stale })]
      : data.migliore ? [...useLabels(data.migliore, data.migliore.attivabile, data.migliore.lingua), ...(arrivo ? [labelArrivo()] : [])] : [];
    if (segni.length) blocco.append(el("span", { className: "segni" }, ...segni));
    colonna.append(blocco);
  }
  return colonna;
}

/** A row of the list: a game with its platforms (a block, ordine.js). */
function rigaBlocco(blocco, sola = false) {
  const { voci } = blocco;
  const primo = lowest(blocco);
  const { data } = addedFirst(voci);
  const tipi = tipiDellaVoce(primo.data);
  const piu = voci.length > 1;
  const typesText = onlyKeys(tipi) ? [] : [typesLabel(tipi)];
  // Platforms with different editions or types: one line for each, in the order of the prices
  // (Cala, 08/12/2026), with the types unless only keys; the same for all keeps the single line.
  const byEdition = editionLines(voci);
  const dettaglio = byEdition
    ?? (piu ? [data.edizione.nome] : [data.edizione.nome, platformName(data.piattaforma)]).concat(typesText).join(", ");
  const fuoco = `apri:blocco:${blocco.gruppo}|`;
  // Title, cover and cost are the whole game's, also when a filter shows only some of its platforms.
  const tutte = sola ? [] : inGroup(lista, blocco.gruppo);
  const intero = tutte.length ? { voci: tutte } : blocco;
  const copertina = addedFirst(intero.voci).data;
  const titolo = copertina.titolo ?? "";
  const gioco = rigaGioco(
    { titolo, copertina: covers.get(coverKey(copertina)), key: coverKey(copertina), dettaglio, nastro: true },
    // The click after a hold or a swipe never gets here (the click listener of the gesture).
    () => apriScheda(giocoDaDocumento(primo.data), apriLista, primo.data.edizione.id, primo.data, fuoco),
    fuoco,
  );
  gioco.querySelector(".copertina").draggable = false;
  if (titoloTenuto === fuoco) gioco.classList.add("held");
  gioco.querySelector(".titolo-riga").dataset.gruppo = blocco.gruppo;

  // Under the title, the long sentence of «Conviene»: who makes it worth it, with the seal after
  // the shop's name unless it is already in «N% in meno di …» (sealInSaving).
  const etichette = el("div", { className: "etichette" });
  for (const voce of voci) {
    const testo = vecchia(voce.data) ? null : testoOccasione(voce.data);
    if (!testo) continue;
    const nodi = sealInSaving(voce.data) ? [testo.testo] : [sigillo(testo.negozio), testo.resto];
    etichette.append(el("span", {}, piu ? `${shortName(voce.data.piattaforma)}: ` : "", ...nodi));
  }

  const pagine = [...new Set(voci.map((v) => v.data.pagina))];
  const errore = voci.map((v) => aggiornatore.errore(v.id)).find(Boolean);
  const inCorso = pagine.some((p) => aggiornatore.inCorso(p));
  const vecchio = voci.map((v) => v.data.aggiornato).sort()[0];
  const situazione = el("span", {
    className: errore && !inCorso ? "errore" : "",
    textContent: inCorso ? "Aggiorno…" : errore ? `Non aggiornato: ${errore}` : `Prezzi di ${quando(vecchio)}`,
  });
  const piede = el("div", { className: "piede" }, situazione,
    el("div", { className: "azioni-riga" },
      bottone("quieto", "Aggiorna", () => aggiornaRiga(pagine), {
        fuoco: `aggiorna:${blocco.gruppo}|`, etichetta: `Aggiorna i prezzi di ${titolo}`,
      }),
      // With swipes on Android the row has no «Togli»: the swipe and the sheet do it (SPEC A8).
      contesto.android && contesto.swipe ? "" : bottone("quieto", "Togli", (evento) => togliConChiusura(evento.currentTarget.closest(".voce"), voci, titolo, fuoco), {
        fuoco: `togli:${blocco.gruppo}|`, etichetta: `Togli ${titolo} dalla lista`,
      })));
  // «Nel totale» only where more platforms are shown: a game on one platform counts with it.
  const contato = piu && intero.voci.length > 1 ? counted(intero.voci) : null;
  // With no price on any platform the game adds nothing: no platform is «Nel totale».
  const li = el("li", { className: "voce" }, gioco, prezziDelBlocco(voci, priced(contato?.voce) ? contato : null, titolo, fuoco), etichette.childNodes.length ? etichette : "", piede);
  datiRiga.set(li, { voci, pagine, titolo });
  li.addEventListener("pointerdown", (evento) => iniziaGesto(evento, li));
  // The long press of a finger opens no menu; a drag starts no image drag.
  li.addEventListener("contextmenu", (evento) => { if (gesto?.stato.puntatore === "touch") evento.preventDefault(); });
  li.addEventListener("dragstart", (evento) => evento.preventDefault());
  return li;
}

/**
 * The update of the pages of a row: «Aggiorna» of the row and the swipe to the left. It asks only
 * the pages `rowRefresh` gives: not those read less than 60 s ago, and nothing when one of the
 * others is already by hand, awaited by the sheet or on its way (SPEC 1.2.5, decisions 5 bis and 14).
 */
function aggiornaRiga(pagine) {
  const { pages } = aggiornatore.rowRefresh(pagine);
  if (!pages.length) return;
  aggiorna(Promise.all(pages.map((p) => aggiornatore.aggiornaPagina(p, { byHand: true }))));
}

// ---- Il titolo che scorre ------------------------------------------------------
// The title of a list row stays on one line, beside the prices when it fits there whole; else on
// a line of its own, as wide as the row, with the prices starting under it (`sotto` on the row,
// titleLayout; Cala, 09/12/2026). When it does not fit even there it ends with «…» and runs right
// to left, in a loop with a short stop, only while it is looked at: the pointer over the row
// (where there is one), a finger holding the row (from the hold, 0.4 s, not from the contact), the
// keyboard focus on it (Cala, 08/12/2026: before, it ran by itself and stopped under the pointer).
// Left, it is still at its start again. A row held down does not open the sheet, select its text
// or open the system menu (the click after a hold is discarded); a short tap opens it. With
// reduced motion it never runs (CSS).

/** Pixels per second of a running title. */
const PASSO = 40;
/**
 * How many rows are moving (a swipe, a «Togli» closing its space, a row put back opening it):
 * the list is drawn again once none is (disegnaLista). A count, not a flag: the first movement
 * that ends must not redraw the list under one still running.
 */
let righeInMovimento = 0;
let ridisegnoRimandato = false;
/** The title a finger holds: the focus key of its row, which has `held` (CSS). */
let titoloTenuto = null;
// The click that closes a hold or a swipe is not a tap: armed at its release, disarmed by the next
// press (see the listeners at the end of the gestures).
let scartaClic = false;
// The gesture in progress, if any (iniziaGesto).
let gesto = null;
// The list waited for a finger and is drawn after the click of the release (decision 4): the
// timer that draws it if no click comes.
let clickWait = 0;
/** How long a list held by a finger waits for the click of the release before it is drawn. */
const CLICK_WAIT_MS = 300;
/** A gesture still open: its finger, or its mouse button, is still down. */
const gestoAperto = () => Boolean(gesto && !gesto.finito);
/** A gesture still open, or the wait for its click: the list is not drawn under the finger. */
const listHeld = () => gestoAperto() || clickWait !== 0;
// What a row was drawn with, by its `li`: the entries and pages it shows (SPEC E), never looked up by game.
const datiRiga = new WeakMap();

const movimentoRidottoQuery = matchMedia("(prefers-reduced-motion: reduce)");
const movimentoRidotto = () => movimentoRidottoQuery.matches;
/** The row as it is now: the list may have been drawn again since the finger went down. */
const trovaRiga = (chiave) => corpoLista.querySelector(`.gioco[data-fuoco="${CSS.escape(chiave)}"]`)?.closest(".voce") ?? null;

function fermaTitolo() {
  titoloTenuto = null;
  for (const riga of corpoLista.querySelectorAll(".gioco.held")) riga.classList.remove("held");
}

function tieniTitolo(chiave) {
  fermaTitolo();
  titoloTenuto = chiave;
  trovaRiga(chiave)?.querySelector(".gioco")?.classList.add("held");
}

/** The pointer goes down on a row: gesti.js decides what it is (tap, hold, swipe), this reads the events and carries out its answers. */
function iniziaGesto(evento, riga) {
  // A second finger while the first is down changes nothing; a finished gesture is still closing
  // its animations (at most ARCHIVIO_MS); an open gesture under a new primary pointer has already
  // been cancelled by the capturing listener on `document`.
  if (gesto) return;
  const mouse = evento.pointerType === "mouse";
  if (mouse && (evento.button !== 0 || !contesto.swipe)) return;
  const chiave = riga.querySelector(".gioco")?.dataset.fuoco;
  const dati = datiRiga.get(riga);
  if (!chiave || !dati) return;
  const { blocked } = aggiornatore.rowRefresh(dati.pagine);
  const { stato, azioni } = inizia({
    puntatore: mouse ? "mouse" : "touch",
    bersaglio: evento.target.closest(".gioco") ? "gioco" : "riga",
    x: evento.clientX,
    y: evento.clientY,
    t: performance.now(),
    larghezza: riga.offsetWidth,
    swipe: contesto.swipe,
    // As the row's «Aggiorna»: allowed only when it would ask a page (SPEC 1.2.5, decisions 5 bis
    // and 14).
    aggiornabile: !blocked,
  });
  const g = { id: evento.pointerId, chiave, stato, timer: 0, idleTimer: 0, ascolti: [], finito: false, inCorso: 0, li: null, binario: null, dx: 0, moved: false,
    blockedWord: blocked === "updated" ? "Aggiornato" : "Aggiorno…" };
  gesto = g;
  const ascolta = (tipo, fatto) => {
    const ascoltatore = (e) => {
      if (e.pointerId !== g.id) return;
      // A mouse that moves with no button down was released where the frame does not hear it.
      const perso = fatto === "muovi" && e.pointerType === "mouse" && e.buttons === 0;
      passa(g, { tipo: perso ? "annulla" : fatto, x: e.clientX, y: e.clientY, t: performance.now() });
    };
    g.ascolti.push([tipo, ascoltatore]);
    document.addEventListener(tipo, ascoltatore);
  };
  ascolta("pointermove", "muovi");
  ascolta("pointerup", "su");
  ascolta("pointercancel", "annulla");
  g.timer = setTimeout(() => passa(g, { tipo: "tempo", t: performance.now() }), TOCCO_MS);
  watchIdle(g);
  try {
    for (const azione of azioni) eseguiAzione(g, azione);
  } catch {
    closeOnError(g);
  }
}

function passa(g, fatto) {
  if (gesto !== g) return;
  let stato;
  try {
    let azioni;
    ({ stato, azioni } = passo(g.stato, fatto));
    g.stato = stato;
    for (const azione of azioni) eseguiAzione(g, azione);
  } catch {
    // An error never leaves a gesture open (SPEC 1.2.5, decision 1).
    closeOnError(g);
    return;
  }
  // A lost gesture has no more to say once the system cancels it; it ends there, not at a `su` that may not come.
  if (stato.nome === "finito" || (stato.nome === "perso" && fatto.tipo === "annulla")) smetti(g);
  else watchIdle(g);
}

/** A gesture that hears nothing from its pointer for idleLimit (gesti.js) is cancelled (decision 3). */
function watchIdle(g) {
  clearTimeout(g.idleTimer);
  const limite = idleLimit(g.stato);
  g.idleTimer = limite ? setTimeout(() => passa(g, { tipo: "annulla", t: performance.now() }), limite) : 0;
}

/** An error inside a gesture: the gesture ends, the title stops, a moving row goes back to rest. */
function closeOnError(g) {
  smetti(g);
  fermaTitolo();
  if (!g.inCorso) fineMovimento(g);
}

/** The gesture has nothing more to listen to; it ends for good when its animations have too. */
function smetti(g) {
  clearTimeout(g.timer);
  clearTimeout(g.idleTimer);
  for (const [tipo, ascoltatore] of g.ascolti) document.removeEventListener(tipo, ascoltatore);
  g.ascolti = [];
  g.finito = true;
  libera(g);
  // The list waited for this finger: it is drawn after the click of the release (decision 4).
  if (ridisegnoRimandato) {
    clearTimeout(clickWait);
    clickWait = setTimeout(releaseList, CLICK_WAIT_MS);
  }
}

/** The list held by a finger is drawn, unless a row moves or another gesture holds it again. */
function releaseList() {
  clearTimeout(clickWait);
  clickWait = 0;
  if (!ridisegnoRimandato || righeInMovimento || listHeld()) return;
  ridisegnoRimandato = false;
  ridisegna();
}

function libera(g) {
  if (g.finito && g.inCorso === 0 && gesto === g) gesto = null;
}

function eseguiAzione(g, azione) {
  switch (azione.tipo) {
    case "scorri-titolo":
      tieniTitolo(g.chiave);
      break;
    case "ferma-titolo":
      fermaTitolo();
      break;
    case "inizia-swipe":
      iniziaSwipe(g);
      break;
    case "segui":
      g.dx = azione.dx;
      g.li?.style.setProperty("--dx", `${azione.dx}px`);
      if (g.binario) {
        const lato = azione.dx > 0 ? "togli" : azione.dx < 0 ? "aggiorna" : "";
        if (g.binario.dataset.lato !== lato) g.binario.dataset.lato = lato;
      }
      break;
    case "oltre":
      if (g.binario) accendiLato(g.binario, azione, g.blockedWord);
      break;
    case "togli":
      if (g.li) togliSwipe(g);
      break;
    case "aggiorna":
      if (g.li) {
        aggiornaRiga(datiRiga.get(g.li).pagine);
        muovi(g, () => tornaRiga(g));
      }
      break;
    case "torna":
      if (g.li) muovi(g, () => tornaRiga(g));
      break;
    case "niente-clic":
      scartaClic = true;
      break;
    // "tocco": nothing, the click arrives by itself.
  }
}

function iniziaSwipe(g) {
  fermaTitolo();
  const li = trovaRiga(g.chiave);
  if (!li) return;
  g.li = li;
  righeInMovimento++;
  g.moved = true;
  try {
    // Not at the pointerdown: the click of a button would go to the row.
    li.setPointerCapture(g.id);
  } catch {
    // The pointer is gone already: the events stop and the gesture ends with `annulla`.
  }
  g.binario = creaBinario(li);
  corpoLista.append(g.binario);
  li.classList.add("trascinata");
  corpoLista.classList.add("taglia-lato");
}

/** Runs the animations of a row and, when they are over, puts it back to rest. */
function muovi(g, lavoro) {
  g.inCorso++;
  // A synchronous error in `lavoro` becomes a rejection, and an error at the end still frees the
  // gesture (SPEC 1.2.5, decision 1).
  new Promise((fatto) => fatto(lavoro())).finally(() => {
    try {
      fineMovimento(g);
    } finally {
      g.inCorso--;
      libera(g);
    }
  });
}

function fineMovimento(g) {
  // The count goes down once, even if closeOnError and an animation both arrive here.
  if (!g.moved) return;
  g.moved = false;
  g.binario?.remove();
  g.binario = null;
  if (g.li) {
    g.li.classList.remove("trascinata");
    g.li.style.removeProperty("--dx");
    fermaAnimazioni(g.li);
  }
  corpoLista.classList.remove("taglia-lato");
  liberaLista();
}

/** A row has stopped moving: once none is, the list postponed while they moved is drawn now. */
function liberaLista() {
  righeInMovimento--;
  if (righeInMovimento) return;
  if (ridisegnoRimandato) {
    ridisegnoRimandato = false;
    ridisegna();
  }
  for (const fatto of attesaFerme.splice(0)) fatto();
}

/** Who waits for no row to move (righeFerme). */
const attesaFerme = [];
const righeFerme = () => (righeInMovimento ? new Promise((fatto) => attesaFerme.push(fatto)) : Promise.resolve());

/** The row slides right and fades, then closes its space; `togliRiga` starts at once. */
function togliSwipe(g) {
  const { voci, titolo } = datiRiga.get(g.li);
  const rimozione = togliRiga(voci, titolo, g.chiave, postoDi(g.li));
  // After the call: its first step still counts this row to find the focus. Next removals skip it.
  g.li.classList.add("uscente");
  // If it fails the redraw puts the row back; if it works the redraw takes it away.
  ridisegnoRimandato = true;
  muovi(g, async () => {
    await anima(g.li, [{ transform: `translateX(${g.dx}px)`, opacity: 1 }, { transform: `translateX(${g.li.offsetWidth}px)`, opacity: 0 }], 200, "ease-in");
    g.li.style.visibility = "hidden";
    g.binario?.remove();
    await chiudiSpazio(g.li);
    await attesaArchivio(rimozione);
  });
}

/** A removal waited on by a moving row: at most ARCHIVIO_MS (gesti.js), then the row stops all the same. */
const attesaArchivio = (rimozione) => entro(rimozione, new Promise((fatto) => setTimeout(fatto, ARCHIVIO_MS)));

const tornaRiga = (g) => anima(g.li, [{ transform: `translateX(${g.dx}px)` }, { transform: "translateX(0px)" }], 180, "cubic-bezier(.2,.8,.2,1)");

/**
 * An animation that stays at its end until `fineMovimento`; none with reduced motion. It is over
 * at its end or at its duration plus MARGINE_MS (gesti.js), the first of the two: what follows it
 * never waits for an animation that does not end. Reduced motion takes the same path, at once.
 */
async function anima(nodo, frames, duration, easing) {
  const animazione = movimentoRidotto() || typeof nodo.animate !== "function"
    ? null
    : nodo.animate(frames, { duration, easing, fill: "forwards" });
  await entro(animazione?.finished, new Promise((fatto) => setTimeout(fatto, duration + MARGINE_MS)));
}

const fermaAnimazioni = (nodo) => {
  for (const animazione of nodo.getAnimations?.() ?? []) animazione.cancel();
};

/** A row as tall as it is now, and closed: the two ends of chiudiSpazio and riapriSpazio. */
function altezzaPiena(li) {
  const stile = getComputedStyle(li);
  return { height: `${li.offsetHeight}px`, paddingBottom: stile.paddingBottom, borderBottomWidth: stile.borderBottomWidth };
}
const CHIUSA = { height: "0px", paddingBottom: "0px", borderBottomWidth: "0px" };

/** The rows below climb instead of jumping (SPEC, decision 3). */
function chiudiSpazio(li) {
  const da = altezzaPiena(li);
  li.style.overflow = "hidden";
  return anima(li, [da, CHIUSA], 160, "ease-out");
}

/** A row moves while `lavoro` runs: the list is drawn when it, and any other movement, is over. */
async function inMovimento(lavoro) {
  righeInMovimento++;
  try {
    return await lavoro();
  } finally {
    ridisegnoRimandato = true;
    liberaLista();
  }
}

/** The «Togli» button of a row: the same closing of the space, without the exit to the side. */
async function togliConChiusura(li, voci, titolo, chiave) {
  // A second Enter on the button: the row is leaving already (a pointer cannot reach it, CSS).
  if (li.classList.contains("uscente")) return;
  const rimozione = togliRiga(voci, titolo, chiave, postoDi(li));
  li.classList.add("uscente"); // after the call: its first step still counts this row (postoDi)
  // Another row is moving (a swipe): the space closes at the redraw, not under its track. The row
  // counts as moving all the same, so that the list is drawn again once its removal is over,
  // whether it worked or not.
  if (righeInMovimento) return inMovimento(() => attesaArchivio(rimozione));
  await inMovimento(() => Promise.all([chiudiSpazio(li), attesaArchivio(rimozione)]));
}

const DISEGNI = {
  togli: "M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v6 M14 11v6",
  aggiorna: "M4 12a8 8 0 0 1 13.66-5.66 M18 3v4h-4 M20 12a8 8 0 0 1-13.66 5.66 M6 21v-4h4",
};

function disegno(lato) {
  const svg = document.createElementNS(SVG, "svg");
  for (const [nome, valore] of Object.entries({
    viewBox: "0 0 24 24", width: "24", height: "24", fill: "none", stroke: "currentColor", "stroke-width": "2",
    "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", focusable: "false",
  })) svg.setAttribute(nome, valore);
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", DISEGNI[lato]);
  svg.append(path);
  return el("span", { className: "disegno" }, svg);
}

/** The track under a dragged row: its size and place, and the two sides (only the uncovered one shows, CSS). */
function creaBinario(li) {
  const binario = el("div", { className: "binario" },
    el("div", { className: "lato togli" }, disegno("togli"), el("span", { className: "parola", textContent: "Togli" })),
    el("div", { className: "lato aggiorna" }, disegno("aggiorna"), el("span", { className: "parola", textContent: "Aggiorna" })));
  binario.setAttribute("aria-hidden", "true");
  Object.assign(binario.style, { top: `${li.offsetTop}px`, left: `${li.offsetLeft}px`, width: `${li.offsetWidth}px`, height: `${li.offsetHeight}px` });
  return binario;
}

/**
 * Past the margin the side is lit (circle and word); blocked, only the word (`parola`, for the
 * «aggiorna» side) and the grey drawing.
 */
function accendiLato(binario, { lato, valore, bloccato }, parola = "Aggiorno…") {
  const nodo = binario.querySelector(`.lato.${lato}`);
  if (!nodo) return;
  nodo.classList.toggle("acceso", valore && !bloccato);
  nodo.classList.toggle("bloccato", valore && bloccato);
  if (lato === "aggiorna") nodo.querySelector(".parola").textContent = bloccato ? parola : "Aggiorna";
}

// Only the click that closes a hold or a swipe is discarded: it comes after the release and before
// any other press. A touch makes none after a swipe, so the next press disarms it, and the first
// tap after a gesture always acts, «Annulla» too (cloud review, 10/12/2026). A keyboard click
// (`detail` 0) is never one. Any other click is another action, and the held title stops (SPEC C3).
// A gesture still open when a primary pointer goes down anywhere has lost its release (the list
// drawn under a finger, a mouse released outside the frame): it is cancelled, as the system would
// do, and its row goes back to rest. A second finger (`isPrimary` false) changes nothing (SPEC
// 1.2.5, decisions 1 and 2).
document.addEventListener("pointerdown", (evento) => {
  scartaClic = false;
  if (gestoAperto() && evento.isPrimary) passa(gesto, { tipo: "annulla", t: performance.now() });
}, true);
document.addEventListener("click", (evento) => {
  // The list held by a finger is drawn after this click has reached its button (decision 4).
  if (clickWait) setTimeout(releaseList, 0);
  const chiude = scartaClic && evento.detail > 0;
  scartaClic = false;
  if (chiude) {
    evento.preventDefault();
    evento.stopPropagation();
    return;
  }
  fermaTitolo();
}, true);

/**
 * Where the line of a row's title ends when it stays beside the prices: a little before the
 * button of the first price, past its tint and its focus ring (every price is a button, also the
 * note of a row with no price, Cala, 09/12/2026); the end of the game's column (`cell`) when the
 * row has none.
 */
function titleEnd(row, cell, gap) {
  const first = row.querySelector(".prezzo-riga .primo");
  return first ? first.getBoundingClientRect().left - gap : cell.right;
}

/**
 * The platform names of the rows with more platforms: each shows the longest of its names (the
 * `data-nomi` list) that stays on the line of its price, else the shortest. All start with the
 * longest, then only those that wrap step down: at most three rounds for the whole list.
 */
function misuraNomi() {
  const nomi = [];
  const liste = [];
  for (const nome of corpoLista.querySelectorAll(".scala-riga .valore .nome[data-nomi]")) {
    const lista = JSON.parse(nome.dataset.nomi);
    if (lista.length < 2) continue; // one name: nothing to choose
    nomi.push(nome);
    liste.push(lista);
    if (nome.textContent !== lista[0]) nome.textContent = lista[0];
  }
  if (!nomi.length) return;
  const indice = nomi.map(() => 0);
  const maxGiri = Math.max(0, ...liste.map((l) => l.length - 1));
  for (let giro = 0; giro < maxGiri; giro++) {
    const sopra = nomi.map((nome) => {
      const prezzo = nome.parentElement.querySelector("b, .senza");
      return Boolean(prezzo) && prezzo.getBoundingClientRect().top >= nome.getBoundingClientRect().bottom - 1;
    });
    let cambiato = false;
    nomi.forEach((nome, i) => {
      if (!sopra[i] || indice[i] >= liste[i].length - 1) return;
      indice[i] += 1;
      nome.textContent = liste[i][indice[i]];
      cambiato = true;
    });
    if (!cambiato) break;
  }
}

/**
 * Measures the titles of the list: which go on a line of their own (`sotto` on the row), how wide
 * each line is (`--largo`) and which do not fit even so (`scorre`, with the distance and the time
 * of their loop). Every row is measured with its prices beside the title, then placed: all before
 * the page is painted (misuraPresto), so nothing is seen jumping. A title drawn again while it runs
 * keeps the point its loop had reached (`tempi`, by game).
 */
function misuraTitoli(tempi = new Map()) {
  // First the names: the width of the prices' column changes the room of the titles.
  misuraNomi();
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const titles = [...corpoLista.querySelectorAll(".titolo-riga")];
  // The rows on screen as they are seen now: if a row changes place (a title grown longer, a
  // narrower window), the one held stays where it was (holdAnchors), before anything is painted.
  const onScreen = screenAnchors();
  const rows = titles.map((box) => box.closest(".voce"));
  const before = rows.map((row) => row.classList.contains("sotto"));
  // First every write, then every read: one layout for the whole list.
  for (const [i, box] of titles.entries()) {
    // The text alone, as wide as it is (`measuring`), in the width of its column: the copy after
    // it is there only while it runs.
    box.classList.remove("scorre");
    box.classList.add("measuring");
    box.style.removeProperty("--largo");
    rows[i].classList.remove("sotto");
  }
  const misure = titles.map((box, i) => {
    const cell = box.getBoundingClientRect();
    if (!cell.width) return { box };
    // Never less than nothing.
    const room = (end) => Math.max(0, end - cell.left);
    const largo = box.firstChild.getBoundingClientRect().width;
    const scelta = titleLayout(largo, room(titleEnd(rows[i], cell, 0.75 * rem)), room(rows[i].getBoundingClientRect().right));
    return { box, scelta, largo };
  });
  let moved = false;
  for (const [i, { box, scelta, largo }] of misure.entries()) {
    box.classList.remove("measuring");
    const under = Boolean(scelta?.under);
    rows[i].classList.toggle("sotto", under);
    if (under !== before[i]) moved = true;
    if (!scelta) continue;
    box.style.setProperty("--largo", `${scelta.room}px`);
    if (!scelta.runs) continue;
    const distanza = largo + 2.5 * rem;
    box.style.setProperty("--distanza", `${distanza}px`);
    box.style.setProperty("--durata", `${Math.max(distanza / PASSO / 0.85, 6).toFixed(2)}s`);
    box.classList.add("scorre");
    const prima = tempi.get(box.dataset.gruppo);
    const giro = box.firstChild.getAnimations?.()[0];
    if (giro && Number.isFinite(prima)) giro.currentTime = prima;
  }
  if (moved) holdAnchors(onScreen, document.activeElement?.dataset?.fuoco);
}

/**
 * The games whose title has a line of its own, before the list is drawn again: the new rows start
 * placed the same way, so the row held on screen (holdAnchors) is held where it will stay, not
 * moved when misuraTitoli places them a frame later.
 */
const righeSotto = () => new Set([...corpoLista.querySelectorAll(".voce.sotto .titolo-riga")].map((box) => box.dataset.gruppo));

/** Where the running titles are in their loop, by game, before the list is drawn again. */
const tempiTitoli = () =>
  new Map([...corpoLista.querySelectorAll(".titolo-riga.scorre")].map((box) => [box.dataset.gruppo, box.firstChild.getAnimations?.()[0]?.currentTime]));

let misuraInAttesa = null;
/** Measures the titles at the next frame, once however many times the list is drawn before it. */
function misuraPresto(tempi) {
  if (misuraInAttesa) return;
  misuraInAttesa = requestAnimationFrame(() => {
    misuraInAttesa = null;
    if (document.body.dataset.vista === "lista") misuraTitoli(tempi);
  });
}
addEventListener("resize", () => misuraPresto(tempiTitoli()));
document.fonts?.ready.then(() => misuraPresto(tempiTitoli()));

/** The place of a row among the rows of the list that are not leaving it (`uscente`). */
const righeRimaste = () => [...corpoLista.querySelectorAll(".voce:not(.uscente)")];
const postoDi = (li) => righeRimaste().indexOf(li);
const nonSalvata = (e) => avvisa(`La lista non è stata salvata: ${e.message}`, true);

/**
 * The entries being removed by `togliRiga`, by id, that the list does not draw: while the removal
 * runs (Infinity), and once it is over until `lista` comes from a read started after it (the
 * number of the last read started before: rileggiLista drops them). So a row taken away never
 * comes back, not even for a frame, also when the list drawn meanwhile was read before the
 * removal or cannot be read at all; one that could not be taken away comes back as it was (cloud
 * review and code review, 10/12/2026). «Annulla» holds the entries it puts back here (Infinity),
 * from before it writes them until its own redraw (second code review, 11/12/2026).
 */
const inUscita = new Map();

/** Removes the entries of a row from the list: «Togli» of the row and the swipe to the right. */
async function togliRiga(voci, titolo, chiave, posto) {
  for (const voce of voci) inUscita.set(voce.id, Infinity);
  let tolte;
  try {
    tolte = new Set((await togliConAnnulla(voci, { titolo, piattaforma: null, chiave, posto })).map((voce) => voce.id));
  } catch (e) {
    // Nothing was taken away: the row comes back as it was.
    for (const voce of voci) inUscita.delete(voce.id);
    nonSalvata(e);
    ridisegna();
    return;
  }
  // Over: those taken away hidden until a read started from now on is in `lista`, unless «Annulla»
  // has them already; those that could not be taken away come back now (second code review).
  for (const voce of voci) {
    if (inUscita.get(voce.id) !== Infinity) continue;
    if (tolte.has(voce.id)) inUscita.set(voce.id, letture);
    else inUscita.delete(voce.id);
  }
  try {
    await rileggiLista();
  } catch {
    // The entries stay hidden: the next change of the archive reads the list again.
  }
  ridisegna();
}

/**
 * Removes some entries: every platform of a game, or the two editions of one platform.
 * Returns what it took away, to put it back (togli, annulla.js): the documents and the covers
 * it deleted, the keys of the covers nobody uses and the errors. A cover stays when a document
 * of the list as the archive holds it after the deletions still has its key: so a list from
 * another device that arrived meanwhile keeps its covers, and one not arrived yet is not known.
 */
async function togliTutte(voci) {
  const tolte = await togli(voci, { desideri, copertine, chiaveCopertina: coverKey });
  for (const key of tolte.libere) coverRequests?.forget(key);
  return tolte;
}

// ---- L'avviso «Annulla» ------------------------------------------------------
// One element, made once, outside `#vista`: it stays when the view changes (SPEC B5). The
// removal it can undo is `annullo`; the time and the texts come from annulla.js.

const avvisoAnnulla = (() => {
  const testo = el("p", { className: "annulla-testo" });
  const pulsante = bottone("quieto", "Annulla", () => rimettiTutto(), { etichetta: "Annulla" });
  const barra = el("div", { className: "annulla-barra" });
  barra.setAttribute("aria-hidden", "true");
  const nodo = el("div", { className: "annulla", hidden: true }, testo, pulsante, barra);
  document.body.append(nodo);
  return { nodo, testo, pulsante, barra };
})();

/** The open notice: { rim (the removal, as annulla.js keeps it), chiave, posto, timer, barra, rimettendo }. */
let annullo = null;
/** Counts the removals: only the last one opens a notice, an earlier one stays final. */
let ultimaRimozione = 0;

/** The button says the seconds left only with reduced motion; its accessible name is always «Annulla». */
function scriviBottone() {
  if (!annullo) return;
  const testo = movimentoRidotto() ? testoBottone(annullo.rim, performance.now()) : "Annulla";
  // The text node changes in place, and only when the text does: in WebKitGTK a text node
  // replaced between press and release of the mouse cancels the click on «Annulla».
  const scritta = avvisoAnnulla.pulsante.firstChild;
  if (scritta.data !== testo) scritta.data = testo;
}

/** Opens the notice for a removal; a notice open before is replaced (its removal stays). */
function apriAnnulla(rim, chiave, posto, fuoco) {
  chiudiAnnulla();
  const { nodo, testo, barra, pulsante } = avvisoAnnulla;
  const frasi = testi(rim);
  testo.textContent = frasi.avviso;
  annullo = { rim, chiave, posto, timer: 0, barra: null, rimettendo: false };
  nodo.hidden = false;
  scriviBottone();
  document.documentElement.style.setProperty("--annulla-alto", `${nodo.offsetHeight + 12}px`);
  document.documentElement.classList.add("con-annulla");
  if (!movimentoRidotto() && typeof nodo.animate === "function") {
    // An appearance that does not end is taken away: the notice never stays transparent.
    anima(nodo, [{ opacity: 0 }, { opacity: 1 }], 120, "ease-out").then(() => fermaAnimazioni(nodo));
    annullo.barra = barra.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: resta(rim, performance.now()), easing: "linear", fill: "forwards" });
  }
  annullo.timer = setInterval(batti, 250);
  announceWait(frasi.annuncio);
  // The focus was in the row that is gone: it goes to «Annulla», not nowhere.
  if (fuoco) pulsante.focus({ preventScroll: true });
  // A notice that replaces another while the keyboard focus is already on the button gets no
  // `focus` event: the time must stop all the same (SPEC, decision 8).
  if (document.activeElement === pulsante && pulsante.matches(":focus-visible")) fermaConto(true, "fuoco");
}

function chiudiAnnulla() {
  if (!annullo) return;
  clearInterval(annullo.timer);
  annullo.barra?.cancel();
  annullo = null;
  avvisoAnnulla.nodo.hidden = true;
  document.documentElement.style.removeProperty("--annulla-alto");
  document.documentElement.classList.remove("con-annulla");
}

/** Every 250 ms: the time may be over; with reduced motion the seconds in the button change. */
function batti() {
  if (!annullo || annullo.rimettendo) return;
  if (scaduta(annullo.rim, performance.now())) scadenza();
  else scriviBottone();
}

/** The time is over: the removal stays. The focus on «Annulla» goes to a row first, never nowhere. */
function scadenza() {
  if (document.activeElement === avvisoAnnulla.pulsante) {
    const righe = document.body.dataset.vista === "lista" && annullo.posto !== null ? righeRimaste() : [];
    // The row that took the place of the one removed, the one before it if that was the last.
    const riga = righe[Math.min(annullo.posto, righe.length - 1)];
    (riga?.querySelector(".gioco") ?? $("testo")).focus();
  }
  chiudiAnnulla();
}

/** Stops or restarts the count for a reason (annulla.js), and the bar with it. */
function fermaConto(ferma, motivo) {
  if (!annullo) return;
  annullo.rim = (ferma ? pausa : riprendi)(annullo.rim, motivo, performance.now());
  if (annullo.rim.motivi.length) annullo.barra?.pause();
  else annullo.barra?.play();
  scriviBottone();
}

// Only a mouse over the notice and a keyboard focus on the button stop the time; a touch does not.
avvisoAnnulla.nodo.addEventListener("pointerenter", (evento) => { if (evento.pointerType === "mouse") fermaConto(true, "puntatore"); });
avvisoAnnulla.nodo.addEventListener("pointerleave", () => fermaConto(false, "puntatore"));
avvisoAnnulla.pulsante.addEventListener("focus", () => { if (avvisoAnnulla.pulsante.matches(":focus-visible")) fermaConto(true, "fuoco"); });
avvisoAnnulla.pulsante.addEventListener("blur", () => fermaConto(false, "fuoco"));

/** Removes entries and opens the notice that can undo it; whoever calls handles the errors. Returns the entries taken away. */
async function togliConAnnulla(voci, { titolo, piattaforma, chiave, posto }) {
  // Before the removal: was the focus inside the row that goes?
  const mia = ++ultimaRimozione;
  const fuoco = posto !== null && document.activeElement?.closest?.(".voce") === righeRimaste()[posto];
  // A cover that could not be deleted (`erroriCopertine`) says nothing: the entries are gone, and
  // the notice and its announcement stay (cloud review, 10/12/2026).
  const { errori, ...tolte } = await togliTutte(voci);
  // Nothing was taken away and something failed: the caller shows the error.
  if (tolte.voci.length === 0 && errori.length) throw errori[0];
  // A removal started after this one: this stays final, without a notice.
  if (tolte.voci.length && mia === ultimaRimozione) {
    apriAnnulla(nuovaRimozione({ voci: tolte.voci, copertine: tolte.copertine, titolo, piattaforma, secondi: contesto.annullaSecondi, t: performance.now() }), chiave, posto, fuoco);
  }
  if (errori.length) nonSalvata(errori[0]);
  return tolte.voci;
}

/** «Annulla»: puts back what is not back already (a document that came back is never overwritten). */
async function rimettiTutto() {
  const corrente = annullo;
  if (!corrente || corrente.rimettendo) return;
  corrente.rimettendo = true;
  const { rim, chiave } = corrente;
  // The entries put back are drawn only by the redraw below, once no row moves: a read started by
  // the change of the archive (the entries are written before the covers) would draw the row whole
  // before it opens its space (second code review, 11/12/2026). If something fails they go back
  // as they were.
  const prima = rim.voci.map((voce) => [voce.id, inUscita.get(voce.id)]);
  for (const voce of rim.voci) inUscita.set(voce.id, Infinity);
  // `rimetti` does not reject; the notice and the record stay if something failed, to try again.
  const { errori } = await rimetti(rim, { desideri, copertine });
  if (errori.length) {
    // As rileggiLista would have left them: a read newer than their removal is in `lista` already.
    for (const [id, era] of prima) {
      if (era === undefined || era < letturaInLista) inUscita.delete(id);
      else inUscita.set(id, era);
    }
    corrente.rimettendo = false;
    nonSalvata(errori[0]);
    // Those that did go back show, as the list read meanwhile has them.
    ridisegna();
    return;
  }
  try {
    if (annullo === corrente) chiudiAnnulla();
    announceWait(testi(rim).tornato);
    // The list as it is now, drawn before the focus goes to the row (cloud review, 10/12/2026).
    try {
      await rileggiLista();
    } catch {
      // The change of the archive reads it again.
    }
    // While a row moves (the one that is leaving, another one) the list is not drawn: the row put
    // back would not be there to take the focus and open its space (code review, 10/12/2026).
    await righeFerme();
  } finally {
    for (const voce of rim.voci) inUscita.delete(voce.id);
  }
  ridisegna();
  const nellaLista = document.body.dataset.vista === "lista";
  const riga = nellaLista && chiave ? trovaRiga(chiave) : null;
  // The button that had the focus is hidden: the focus goes to the row only if it is still
  // nowhere, not if the user put it somewhere while the rows moved (second code review), nor if
  // it is on the «Annulla» of a notice opened meanwhile by another removal (last code review).
  const nascosto = document.activeElement === avvisoAnnulla.pulsante && avvisoAnnulla.nodo.hidden;
  const altrove = document.activeElement && document.activeElement !== document.body && !nascosto;
  if (!altrove) ((nellaLista ? (chiave ? conFuoco(chiave) : null) : conFuoco("lista")) ?? $("testo")).focus();
  if (riga) riapriSpazio(riga);
}

/** The row put back opens its space: the rows below go down instead of jumping (the opposite of chiudiSpazio). */
function riapriSpazio(li) {
  const a = altezzaPiena(li);
  // The change of the archive made by «Annulla» arrives after this redraw: while the row opens
  // the list is not drawn again, or the row would be replaced by one already open.
  return inMovimento(async () => {
    li.style.overflow = "hidden";
    await anima(li, [CHIUSA, a], 160, "ease-out");
    fermaAnimazioni(li);
    li.style.overflow = "";
  });
}

// Search and filters of the list (ordine.js): they last as long as the skill is open.
let filtriLista = { testo: "", tipo: "", negozio: "", piattaforma: "", edizione: "" };
// Il filtro dei giochi che conviene comprare dal negozio ufficiale o da un preferito.
let soloOccasioni = false;

/** Writes fields of the document `impostazioni/main`, keeping the others (another device may have written them). */
async function salvaImpostazioni(campi) {
  const prima = (await impostazioni.get("main"))?.data;
  await impostazioni.put("main", { ...(prima && typeof prima === "object" ? prima : {}), ...campi });
}

const FILTRI_LISTA = [
  // [key in filtriLista, key in filterOptions, label, «all»]
  ["tipo", "tipi", "Tipo", "Tutti"],
  ["negozio", "negozi", "Negozio", "Tutti"],
  ["piattaforma", "piattaforme", "Piattaforma", "Tutte"],
  ["edizione", "edizioni", "Edizione", "Tutte"],
];

/**
 * The tools above the list, made once and kept while the list is drawn again (whoever is
 * typing in the search does not lose the place): «Cerca nella lista» and «Ordina per» in
 * view, the filters inside «Filtri».
 */
function creaStrumenti() {
  const cercaNellaLista = el("input", { type: "search", placeholder: "Cerca nella lista", maxLength: 80 });
  cercaNellaLista.setAttribute("aria-label", "Cerca nella lista");
  cercaNellaLista.addEventListener("input", () => {
    filtriLista = { ...filtriLista, testo: cercaNellaLista.value };
    disegnaLista();
  });
  const ordina = el("select", {}, ...ORDERS.map((o) => el("option", { value: o.id, textContent: o.label })));
  ordina.addEventListener("change", () => {
    ordineLista = cleanOrder(ordina.value);
    salvaImpostazioni({ ordine: ordineLista }).catch((e) => avvisa(`L'ordine non è stato salvato: ${e.message}`, true));
    disegnaLista();
  });
  const menu = Object.fromEntries(FILTRI_LISTA.map(([chiave]) => {
    const scelta = el("select");
    scelta.addEventListener("change", () => {
      filtriLista = { ...filtriLista, [chiave]: scelta.value };
      disegnaLista();
    });
    return [chiave, scelta];
  }));
  const casella = el("input", { type: "checkbox" });
  casella.addEventListener("change", () => {
    soloOccasioni = casella.checked;
    disegnaLista();
  });
  const sommario = el("summary", { className: "quieto" });
  const filtri = el("details", { className: "filtri-lista" }, sommario,
    el("div", { className: "filtri" }, ...FILTRI_LISTA.map(([chiave, , etichetta]) => el("label", {}, etichetta, menu[chiave]))),
    el("label", { className: "filtro" }, casella, "Solo quelle che convengono"));
  const nodo = el("div", { className: "strumenti" },
    el("div", { className: "riga-strumenti" }, cercaNellaLista, el("label", { className: "ordina" }, "Ordina per", ordina)), filtri);
  let opzioni = "";
  return {
    nodo,
    /** Brings the menus to the list as it is now: only the options present, and the order saved. */
    aggiorna(blocchi) {
      const presenti = filterOptions(lista);
      const nuove = JSON.stringify(presenti);
      if (nuove !== opzioni) {
        opzioni = nuove;
        for (const [chiave, elenco, , tutti] of FILTRI_LISTA) {
          // A filter whose option has left the list (its last game, or the shop of its best price) goes back to all.
          if (!presenti[elenco].some((o) => o.id === filtriLista[chiave])) filtriLista = { ...filtriLista, [chiave]: "" };
          menu[chiave].replaceChildren(el("option", { value: "", textContent: tutti }),
            ...presenti[elenco].map((o) => el("option", { value: o.id, textContent: o.nome, selected: o.id === filtriLista[chiave] })));
        }
      }
      ordina.value = ordineLista;
      casella.checked = soloOccasioni;
      const attivi = FILTRI_LISTA.filter(([chiave]) => filtriLista[chiave]).length + Number(soloOccasioni);
      sommario.textContent = attivi ? `Filtri (${attivi})` : "Filtri";
      // From two games up; still there while something is filtered, so it can be undone.
      nodo.hidden = blocchi < 2 && !attivi && !filtriLista.testo;
    },
  };
}

let strumenti = null;
const testaLista = el("header", { className: "intestazione" });
const corpoLista = el("div", { className: "corpo-lista" });

/**
 * Whether the list must wait: a row moves or a finger holds it (SPEC 1.2.5, decision 1). It is
 * drawn when they finish (liberaLista, smetti, releaseList).
 */
function postponeList() {
  if (!righeInMovimento && !listHeld()) return false;
  ridisegnoRimandato = true;
  return true;
}

function disegnaLista() {
  if (postponeList()) return;
  // The entries of a row being removed are not drawn (togliRiga).
  const visibili = inUscita.size ? lista.filter((voce) => !inUscita.has(voce.id)) : lista;
  const tutti = blocks(visibili);
  strumenti.aggiorna(tutti.length);
  if (!visibili.length) {
    testaLista.replaceChildren();
    corpoLista.replaceChildren(el("p", { className: "nota", textContent: "La lista è vuota. Cerca un gioco qui sopra e aggiungilo: vedrai dove costa meno." }));
    return;
  }
  const tempi = tempiTitoli();
  const sotto = righeSotto();
  const occasioni = soloOccasioni ? visibili.filter((voce) => convieneOra(voce.data)) : visibili;
  const mostrati = shownBlocks(occasioni, ordineLista, filtriLista, convieneOra);
  const righe = mostrati.flatMap((blocco) => {
    try {
      return [rigaBlocco(blocco)];
    } catch {
      // Un documento di forma inattesa (scritto da una versione diversa) non deve nascondere gli
      // altri: the game's platforms are drawn one by one, and «Togli» removes only what is unreadable.
      return blocco.voci.map((voce) => {
        const sola = { gruppo: `${blocco.gruppo}:${voce.id}`, voci: [voce] };
        try {
          return rigaBlocco(sola, true);
        } catch {
          return el("li", { className: "voce" }, el("span", { textContent: "Una voce della lista non è leggibile." }),
            bottone("quieto", "Togli", (evento) => togliRiga([voce], "Un elemento", null, postoDi(evento.currentTarget.closest(".voce"))), { fuoco: `togli:${sola.gruppo}|` }));
        }
      });
    }
  });
  // One platform per game: the one Cala chose, else the cheapest (costo.js).
  const totale = listCost(tutti.map((b) => b.voci));
  const scelte = tutti.some((b) => b.voci.length > 1 && b.voci.some((v) => isChosen(v.data)));
  const giro = aggiornatore.giro();
  const tutto = bottone("quieto", "Aggiorna tutto", () => aggiorna(aggiornatore.aggiornaTutte(roundOrder(lista, ordineLista, convieneOra))), { fuoco: "tutto" });
  tutto.disabled = aggiornatore.occupato();
  testaLista.replaceChildren(
    el("div", {},
      el("h1", { textContent: "La tua lista" }),
      el("p", { textContent: `${tutti.length === 1 ? "1 gioco" : `${tutti.length} giochi`}, ${euro(totale)} ${scelte ? "con le piattaforme che hai scelto" : "ai prezzi migliori"}` }),
      giro ? el("p", { className: "nota", textContent: `Aggiorno ${giro.n} di ${giro.di}` }) : ""),
    tutto);
  const vuota = soloOccasioni && !filtriLista.testo && FILTRI_LISTA.every(([chiave]) => !filtriLista[chiave])
    ? "In questo momento nessun gioco della lista conviene comprarlo dal negozio ufficiale o da un preferito."
    : "Nessun gioco della lista corrisponde alla ricerca o ai filtri.";
  corpoLista.replaceChildren(righe.length ? el("ul", { className: "giochi" }, ...righe) : el("p", { className: "nota", textContent: vuota }));
  for (const box of corpoLista.querySelectorAll(".titolo-riga")) if (sotto.has(box.dataset.gruppo)) box.closest(".voce").classList.add("sotto");
  misuraPresto(tempi);
}

/** Va alla lista (navigazione): da qui in poi le risposte di ricerche e schede non servono più. */
function apriLista() {
  richiesta++;
  // A postponed list is not measured either: conIlFuoco reads every row's place (layout).
  cambiaVista("lista", () => {
    if (!postponeList()) conIlFuoco(disegnaLista);
  });
  avvisa("");
  strumenti ??= creaStrumenti();
  vista.replaceChildren(testaLista, strumenti.nodo, corpoLista);
  disegnaLista();
}

// Covers of the games (copertine.js): asked from a sheet only, once its prices arrived (1.2.2:
// the list never asks, so its updates do not wait behind them), with personal.net.image, in
// the queue as automatic requests, redrawn small on a canvas. Older apps have no net.image:
// the rows keep their empty frame.
const loadImage = (url) => {
  const img = dataImage(new Image(), url);
  return img.decode().then(() => img);
};
function drawImage(img, width, height, type, quality) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  canvas.getContext("2d").drawImage(img, 0, 0, width, height);
  return canvas.toDataURL(type, quality);
}
const redrawCover = (url) => shrink(url, { load: loadImage, draw: drawImage });
const inList = (key) => lista.some((v) => coverKey(v.data) === key);
const coverRequests =
  typeof personal.net.image === "function"
    ? createCovers({
        queue: coda,
        image: (url) => personal.net.image(url),
        trusted: immagineFidata,
        shrink: redrawCover,
        // A game in the list: saved, in place of the old cover. Otherwise the open sheet keeps
        // it in memory, and saves it if the game goes into the list. `false`: not kept.
        save: async (key, doc) => {
          if (inList(key)) return copertine.put(key, doc).then(() => true);
          if (foglio?.copertina !== key) return false;
          foglio.coverDoc = doc;
          fillCover(key, doc.dataUrl);
          return true;
        },
        // In the list, or the sheet still open, and the background updates not stopped by the site.
        wanted: (key) => !aggiornatore.stopped() && (inList(key) || foglio?.copertina === key),
      })
    : null;

/** The trusted image the read page of the sheet's cover product indicates, or `null`. */
function sheetCoverPage(f) {
  const letta = [...f.lette.values()].find((l) => coverKey({ prodotto: l.gioco.id }) === f.copertina);
  return letta ? immagineFidata(letta.prodotto.immagine ?? letta.gioco.immagine) : null;
}

/**
 * The cover of the sheet's game, once a page's prices arrived: asked when there is no valid
 * saved one, or when the page indicates another image than its reference; the one the sheet
 * already has (the search's) is not asked again (copertine.js, sheetCoverStep). The saved
 * cover is read here, not from `covers`: one written a moment ago may not be there yet.
 */
async function askSheetCover(f) {
  const key = f.copertina;
  const page = sheetCoverPage(f);
  if (!coverRequests || !key || !page) return;
  try {
    const saved = (await copertine.get(key))?.data;
    const memory = f.coverDoc?.dataUrl ?? searchCovers?.get(key);
    const step = sheetCoverStep({ page, saved: validCover(saved), source: saved?.fonte, memory });
    if (step === "ask") coverRequests.request({ prodotto: key, immagine: page });
    else if (step === "memory" && inList(key)) await keepSheetCover(f, saved);
    // A cover saved before 1.2.2 gets the page's image as its reference, without a request; only
    // the known fields are written again (a synced document may carry others).
    else if (step === "mark") await copertine.put(key, { dataUrl: saved.dataUrl, larghezza: saved.larghezza, altezza: saved.altezza, fonte: page });
  } catch {
    // A cover that cannot be read or written stays as it is: the sheet works without it.
  }
}

/** The sheet's cover becomes that of `key` (the row's): the one in memory was of the other. Whether it changed. */
function setSheetCover(f, key) {
  if (f.copertina === key) return false;
  f.copertina = key;
  f.coverDoc = null;
  return true;
}

/**
 * A game of the sheet put in the list: the cover the sheet has in memory is saved, without
 * another request (the one it asked for, or the search's from the CDN redrawn small), with the
 * page's image as its reference, unless one is saved. Whether the game has a cover now.
 */
async function keepSheetCover(f, saved) {
  const key = f.copertina;
  const page = sheetCoverPage(f);
  if (!key || !page) return false;
  // `saved`: the document just read by the caller, when there is one.
  if (validCover(saved !== undefined ? saved : (await copertine.get(key))?.data)) return true;
  const search = searchCovers?.get(key);
  const doc = f.coverDoc ?? (search ? await redrawCover(search) : null);
  if (doc) await copertine.put(key, { ...doc, fonte: page });
  return Boolean(doc);
}

// A ogni cambiamento della lista (anche da un altro dispositivo) si rilegge e si ridisegna.
let letture = 0;
/** The number of the read `lista` comes from. */
let letturaInLista = 0;
/**
 * Reads the list again. When it ends `lista` comes from this read or from one started after it,
 * so it holds every change made before the call; false if that is a later one (it counts, and
 * whoever started it draws the list). Two calls at once never undo each other (code review,
 * 10/12/2026): before, each read started made the one running not count.
 */
async function rileggiLista() {
  const questa = ++letture;
  const nuova = await desideri.list();
  if (questa < letturaInLista) return false;
  lista = nuova;
  letturaInLista = questa;
  for (const [id, prima] of inUscita) if (prima < questa) inUscita.delete(id);
  return true;
}
desideri.onChange(async () => {
  try {
    if (await rileggiLista()) ridisegna();
  } catch {
    // La lista a schermo resta quella di prima: il prossimo cambiamento la rilegge.
  }
});

// The order chosen on another device arrives here too (the search filters do not travel).
impostazioni.onChange(async () => {
  try {
    const ordine = cleanOrder((await impostazioni.get("main"))?.data?.ordine);
    if (ordine === ordineLista) return;
    ordineLista = ordine;
    ridisegna();
  } catch {
    // The order on screen stays: the next change reads it again.
  }
});

// A cover saved here or arriving from another device: the rows and the sheet show it.
let coverReads = 0;
copertine.onChange(async () => {
  const mine = ++coverReads;
  try {
    const docs = await copertine.list();
    if (mine !== coverReads) return;
    covers = coverMap(docs);
    ridisegna();
    // Empty frames, and those of a cover replaced by a new one (another image on the page).
    for (const img of document.querySelectorAll("img.copertina[data-cover]")) {
      const cover = covers.get(img.dataset.cover);
      if (cover && img.getAttribute("src") !== cover) showCover(img, cover);
    }
  } catch {
    // The covers on screen stay as they were.
  }
});

/**
 * One step back inside the skill (back.js): a dialog of the skill closes as «Annulla», a
 * game sheet goes back where it came from, the results go to the list. `false` on the list.
 */
function tornaIndietro() {
  const dialog = document.querySelector("dialog.finestra[open]");
  const step = backStep({ view: document.body.dataset.vista, dialogOpen: Boolean(dialog) });
  if (step === "dialog") dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
  else if (step === "results") apriLista();
  else if (step === "sheet") ritornoScheda();
  return step !== null;
}

// «Back» from the app (the arrow in its bar, the Android Back key); on the list, the app's Home.
if (conOnBack) personal.app.onBack(tornaIndietro);

// Esc does the same from the keyboard. A dialog of the skill closes on Esc by itself.
document.addEventListener("keydown", (evento) => {
  if (evento.key !== "Escape" || evento.defaultPrevented || document.querySelector("dialog.finestra[open]")) return;
  if (tornaIndietro()) evento.preventDefault();
});

$("cerca").addEventListener("submit", (evento) => {
  evento.preventDefault();
  const testo = $("testo").value.trim();
  if (testo) cerca(testo);
});

disegnaFiltri();
apriLista();
// Si riaggiornano da soli i prezzi più vecchi di 12 ore e quelli che non valgono più per
// chi compra (un altro paese, altri segni sui negozi). The queue keeps 5
// seconds from this device's last request to the site (or from the opening, in older apps).
allineaLista();
