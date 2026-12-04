// L'interfaccia della skill: tre viste (la lista, i risultati di una ricerca, la scheda di
// un gioco) dentro #vista. La lettura del sito e le regole sui prezzi stanno in aks.js, le
// regioni in regioni.js, i tipi di offerta in tipi.js, i negozi in negozi.js, gli avvisi in
// avvisi.js, «Conviene» in occasioni.js, il ritmo delle richieste in coda.js, l'aggiornamento
// dei prezzi in aggiorna.js, ciò che la scheda mostra subito dal documento salvato in saved.js.

import { creaAggiornatore } from "./aggiorna.js";
import { backStep } from "./back.js";
import {
  altriPrezzi, daAggiornare, daRileggere, documentoDesiderio, edizionePredefinita, giocoDaDocumento,
  cdnImage, immagineFidata, leggiProdotto, leggiRicerca, linkOfferta, migliorOfferta, paginaDelSito, prezziPreferiti, prezzoUfficiale,
  riallineata, mergeResults, readMoreResults, risparmio, sceltaDi, seguite, SITO, tipiDellaVoce, urlRicerca,
} from "./aks.js";
import { percorsoAggiunta } from "./avvisi.js";
import { countdownText, creaCoda, explainPace, retryOnPace } from "./coda.js";
import { coverKey, createCovers, createSearchCovers, sheetCover, shrink, validCover } from "./copertine.js";
import { euro } from "./formato.js";
import { avoided, counts, ignored, isLabel, isShopId, MAX_SHOPS, newShops, officialId, preferred, shopOptions } from "./negozi.js";
import { occasione, sogliaInCentesimi, testoOccasione } from "./occasioni.js";
import { etichettaStato, linguaOfferta, nelPaese, STATI, statoOfferta } from "./regioni.js";
import { savedSheet, staleLabel } from "./saved.js";
import { defaultTypes, FILTERS, typesLabel, typesWithOffers } from "./tipi.js";

// ---- Piccoli attrezzi -------------------------------------------------------

const $ = (id) => document.getElementById(id);

/** Crea un elemento. I testi che arrivano dal sito passano sempre da `textContent`. */
function el(tag, proprieta = {}, ...figli) {
  const nodo = Object.assign(document.createElement(tag), proprieta);
  nodo.append(...figli);
  return nodo;
}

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
const nome = (voce) => (Object.hasOwn(NOMI, voce.id) ? NOMI[voce.id] : voce.nome);

// I filtri del sito, finché una ricerca non porta l'elenco aggiornato.
const voci = (...ids) => ids.map((id) => ({ id, nome: id }));
const FILTRI_INIZIALI = {
  piattaforme: [
    { id: "pc", nome: "PC" }, { id: "playstation-5", nome: "PlayStation 5" }, { id: "playstation-4", nome: "PlayStation 4" },
    { id: "xbox-series-x", nome: "Xbox Series X" }, { id: "xbox-one", nome: "Xbox One" },
    { id: "switch-2", nome: "Switch 2" }, { id: "switch", nome: "Switch" },
  ],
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
const descrizione = (gioco) => `${nome({ id: gioco.tipo, nome: gioco.tipo })} per ${gioco.piattaforma.nome}`;

// ---- Stato e richieste ------------------------------------------------------

const stato = $("stato");
const waitingNote = $("waiting");
const vista = $("vista");
// The app says how long ago this device last asked the site (personal.net.sinceLastFetch):
// the first request then waits only what is left of the 5 seconds. Older apps: 5 seconds.
const coda = creaCoda({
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
 * 404 con la pagina completa: con `anche404` la si legge lo stesso.
 */
async function pagina(url, { priorita = false, anche404 = false, utile = null } = {}) {
  // Gli indirizzi arrivano anche dall'archivio: prima di chiedere al sito si ricontrolla che
  // sia una pagina che la skill può leggere. Un errore che riguarda solo questa pagina non
  // deve fermare gli aggiornamenti delle altre (vedi aggiorna.js).
  const soloQuesta = (messaggio) => Object.assign(new Error(messaggio), { soloQuestaPagina: true });
  if (!paginaDelSito(url)) throw soloQuesta("Questo indirizzo non è una pagina di Allkeyshop che la skill può leggere.");
  const risposta = await coda.accoda(() => personal.net.fetch(url).catch((e) => { throw explainPace(e, { countdown: priorita }); }), { priorita, utile });
  if (risposta === undefined) return undefined;
  if (risposta.status === 404 && !anche404) throw soloQuesta("Questa pagina non c'è più su Allkeyshop.");
  if (!risposta.ok && risposta.status !== 404) {
    throw new Error(`Allkeyshop ha risposto con un errore (${risposta.status}). Riprova tra poco.`);
  }
  return risposta.text();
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
// La lista: un documento per gioco ed edizione nella raccolta `desideri` (vedi `documentoDesiderio`).
let lista = [];
// The key shops seen so far on the pages read (collection `negozi`, one document per shop:
// the site's id, `{ nome }`). From them the app draws the «Negozi» setting.
let shops = [];
// Chi compra: il paese dell'utente (dall'app), la soglia e i segni sui negozi (dalle
// impostazioni della skill, che l'utente vede nelle Impostazioni dell'app), i nomi dei negozi
// dell'archivio e quali di loro si possono segnare. Se il paese cambia l'app ricarica la
// skill; un negozio si evita anche da qui, con «Evita».
let contesto = { paese: "IT", soglia: 0, segni: {}, nomi: new Map(), segnabili: new Set() };

/** Le impostazioni della skill, come le dà l'app, dentro `contesto`. */
function usaImpostazioni(valori) {
  const segni = valori.negozi && typeof valori.negozi === "object" ? valori.negozi : {};
  contesto = { ...contesto, segni, soglia: sogliaInCentesimi(valori["soglia-ufficiale"]) };
}

/** The shops of the archive as they are used: a numeric id and a name the app would show. */
const readShops = (docs) => docs.filter((d) => isShopId(d.id) && isLabel(d.data?.nome)).slice(0, MAX_SHOPS).map((d) => ({ id: d.id, nome: d.data.nome }));

/**
 * Gives the app the elements of «Negozi» (the official stores and the shops of the archive)
 * and keeps in `contesto` the names and which shops can be marked. The app writes the list
 * only when it has changed. If it refuses it, the list of before stays: nothing else stops.
 */
async function sendShops() {
  const options = shopOptions(contesto.paese, shops);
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

/** Keeps the shops of a page just read that the archive does not have yet. */
async function keepShops(prodotto) {
  const added = newShops(prodotto, new Set(shops.map((s) => s.id)));
  if (!added.length) return;
  for (const shop of added) await negozi.put(shop.id, { nome: shop.nome });
  shops = [...shops, ...added];
  await sendShops();
}

try {
  await personal.ready();
  if (typeof personal.settings?.setOptions !== "function" || typeof personal.app.paese !== "function") {
    throw new Error("serve una versione più recente di Personal. Aggiorna l'app e riapri la Lista desideri.");
  }
  impostazioni = personal.storage.collection("impostazioni");
  desideri = personal.storage.collection("desideri");
  copertine = personal.storage.collection("covers");
  negozi = personal.storage.collection("negozi");
  contesto = { ...contesto, paese: await personal.app.paese() };
  usaImpostazioni(await personal.settings.get());
  shops = readShops(await negozi.list());
  await sendShops();
  const salvate = (await impostazioni.get("main"))?.data ?? {};
  elenchi = { ...FILTRI_INIZIALI, ...salvate.elenchi };
  scelti = salvate.filtri ?? {};
  lista = await desideri.list();
  covers = coverMap(await copertine.list());
} catch (errore) {
  avvisa(`La skill non è riuscita a partire: ${errore.message}`, true);
  throw errore;
}

const inLista = (id) => lista.some((voce) => voce.id === id);
const aggiornatore = creaAggiornatore({
  voci: () => lista,
  scarica: pagina,
  salva: (id, dati) => desideri.put(id, dati),
  contesto: () => contesto,
  letta: keepShops,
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
      if (dati) await desideri.put(id, dati);
    } catch {
      // Una voce illeggibile o non salvata resta com'è: la lista la mostra comunque.
    }
  }
  try {
    aggiorna(aggiornatore.aggiornaTutte(daAggiornare(lista, adesso, contesto)));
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
  return el("em", { className: `etichetta attivazione ${noto}`, textContent: etichettaStato(noto, offerta, contesto.paese) });
}

const maiuscola = (testo) => testo.charAt(0).toUpperCase() + testo.slice(1);

/**
 * The labels that say whether an offer can be used: for a disc «Spedizione da controllare»
 * (its label says the edition, not where it works), for an account none, otherwise the
 * activation in the country; then the language, when the key has only some. `offerta`: an
 * offer of the page or the saved `migliore` of an entry, with its `tipo`.
 */
function useLabels(offerta, stato, lingua) {
  const labels = [];
  if (offerta.tipo === "disco") labels.push(el("em", { className: "etichetta attivazione da-verificare", textContent: "Spedizione da controllare" }));
  else if (offerta.tipo !== "account") labels.push(etichettaAttivazione(stato, offerta));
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
  // Leaving the results: their observer (and with it the old list) goes, and so does the countdown.
  stopCountdown();
  moreObserver?.disconnect();
  moreObserver = null;
  document.body.dataset.vista = nomeVista;
  ridisegna = comeRidisegnare;
}

const conFuoco = (chiave) => [...vista.querySelectorAll("[data-fuoco]")].find((nodo) => nodo.dataset.fuoco.startsWith(chiave));

/** Ridisegna senza far perdere il posto a chi usa la tastiera: il fuoco torna sull'elemento con lo stesso nome. */
function conIlFuoco(disegna) {
  const chiave = document.activeElement?.dataset?.fuoco;
  disegna();
  if (chiave) conFuoco(chiave)?.focus();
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

function rigaGioco({ titolo, copertina: cover, key, dettaglio }, alClic, fuoco) {
  const copertina = showCover(el("img", { className: "copertina", alt: "" }), cover);
  // A cover that arrives later fills this frame (fillCover).
  if (key) copertina.dataset.cover = key;
  const testo = el("div", {}, el("strong", { textContent: titolo }), el("span", { textContent: dettaglio }));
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
 * dropped by a new search; only from the CDN (a blog image is on www and would take the pages'
 * turns). Older apps have no net.image: the results keep their empty frame.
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
    impostazioni.put("main", { elenchi, filtri: scelti }).catch(() => {});
    ultimaRicerca = { testo, filtri: scelti, ...ricerca };
    searchCovers?.reset();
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

const onlyKeys = (tipi) => tipi.length === 1 && tipi[0] === "chiavi";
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
  return [
    el("p", { className: "cifra", textContent: euro(migliore.centesimi) }),
    el("p", { className: "da", textContent: offerSource(migliore) }),
    el("p", { className: "stato-chiave" }, ...etichette),
  ];
}

/**
 * La barra di confronto: intera è il prezzo ufficiale, la parte piena è il prezzo migliore.
 * `nonScelto`: an official store sells the edition, but the user's marks leave it out.
 */
function confronto(migliore, ufficiale, nonScelto = false) {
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
    etichetta: `Apri l'offerta di ${offerta.negozio}, ${tipo.toLowerCase()} a ${euro(offerta.centesimi)}`,
  });
  return el("li", {}, el("b", { textContent: euro(offerta.centesimi) }), negozio, apri);
}

// Il gioco e l'edizione della scheda che si sta guardando (vedi `ancoraQui` in `mostraScheda`).
let schedaAperta = null;

/**
 * `fuoco`: dove mettere il fuoco dopo il disegno («titolo» all'apertura, «edizione» se si è
 * cambiata quella). `tipi`: the offer types pressed on the sheet before this drawing, if any.
 */
function mostraScheda(gioco, prodotto, edizione, letto, indietro, fuoco = "titolo", tipi = null) {
  const idVoce = `${gioco.id}-${edizione}`;
  const voce = () => lista.find((v) => v.id === idVoce);
  // The types pressed: those given, else those the entry in the list follows, else the keys
  // (or the first type on sale).
  const dellEdizione = altriPrezzi(prodotto, edizione);
  const inVendita = typesWithOffers(dellEdizione);
  const premuti = tipi?.length ? tipi : voce() ? tipiDellaVoce(voce().data) : defaultTypes(dellEdizione);
  const scelta = sceltaDi(gioco, edizione, premuti);
  const ridisegnata = (dove, altri = premuti, altraEdizione = edizione) => mostraScheda(gioco, prodotto, altraEdizione, letto, indietro, dove, altri);

  const migliore = migliorOfferta(prodotto, scelta, contesto);
  const ufficiale = prezzoUfficiale(prodotto, scelta, contesto);
  const preferiti = prezziPreferiti(prodotto, scelta, contesto);
  const tutte = seguite(prodotto, scelta);

  const torna = bottoneIndietro(gioco, indietro);

  const testata = sheetHeader(gioco.titolo, coverKey({ prodotto: gioco.id }), descrizione(gioco));

  const selezione = el("select", {}, ...prodotto.edizioni.map((e) => el("option", { value: e.id, textContent: e.nome, selected: e.id === edizione })));
  selezione.dataset.fuoco = "edizione";
  // Another edition: the types its entry follows, if it is in the list; else those pressed
  // here that it sells.
  selezione.addEventListener("change", () => {
    const altra = selezione.value;
    const vende = typesWithOffers(altriPrezzi(prodotto, altra));
    const inListaAnche = lista.some((v) => v.id === `${gioco.id}-${altra}`);
    ridisegnata("edizione", inListaAnche ? null : premuti.filter((id) => vende.includes(id)), altra);
  });
  const edizioni = el("label", { className: "edizione", textContent: "Edizione " }, selezione);

  // The offer types: one button for each type on sale in this edition (and for those
  // pressed), more than one at a time. They are the filter of the price and of the other
  // prices, and what an entry of the list follows. One always stays pressed.
  const gettoni = FILTERS.filter((f) => inVendita.includes(f.id) || premuti.includes(f.id)).map((f) => {
    const premuto = premuti.includes(f.id);
    const gettone = bottone("gettone", f.label, () => {
      const altri = premuto ? premuti.filter((id) => id !== f.id) : [...premuti, f.id];
      if (altri.length) ridisegnata(`tipo:${f.id}`, altri);
    }, { fuoco: `tipo:${f.id}` });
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
      ...priceLines(migliore, ...useLabels(migliore, statoOfferta(migliore, contesto.paese), linguaOfferta(migliore))),
      confronto(migliore, ufficiale, nonScelto),
      chiConviene.length ? el("p", { className: "conviene" }, ...chiConviene) : "");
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
    prezzo.append(el("p", { className: "nota", textContent: tutte.length ? `${motivo} Guarda gli altri prezzi qui sotto.` : motivo }), confronto(migliore, ufficiale, nonScelto));
  }
  prezzo.append(azioni);

  // L'utente può aver cambiato vista mentre una domanda era aperta: la scheda si ridisegna, e
  // il messaggio di stato si tocca, solo se si sta ancora guardando questo gioco in questa edizione.
  const questa = `${gioco.pagina}#${edizione}`;
  schedaAperta = questa;
  const ancoraQui = () => document.body.dataset.vista === "scheda" && schedaAperta === questa;

  // Evitare un negozio: lo ricorda l'app, tra le impostazioni della skill (la x su quel
  // negozio in «Negozi»). La scheda si ricalcola sui prezzi già letti (e con loro le voci di
  // questa pagina già in lista), il resto della lista si riallinea.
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
    await aggiornatore.registra(gioco.pagina, prodotto);
    allineaLista();
  };

  /** La domanda di un avviso, con i suoi bottoni. L'ultimo è sempre quello che non cambia nulla. */
  const chiedi = (conferma) =>
    chiediConferma(conferma.testo, conferma.tipo === "da-verificare"
      ? [[`Evita ${conferma.negozio}`, "evita", "pieno"], ["Tienilo", "tieni", "contorno"], ["Annulla", null, "quieto"]]
      : [["Aggiungi lo stesso", "aggiungi", "pieno"], ["Annulla", null, "quieto"]]);

  // Aggiungere alla lista, o far seguire altri tipi a una voce che c'è già: prima gli avvisi
  // (avvisi.js), poi il documento, che porta i prezzi appena letti e vale per chi compra in
  // quel momento. Una voce che c'è già tiene la sua data di aggiunta.
  const aggiungi = async () => {
    const { aggiungere, nota } = await percorsoAggiunta(prodotto, scelta, { contesto: () => contesto, chiedi, evita });
    if (!aggiungere) return;
    const documento = documentoDesiderio(gioco, prodotto, scelta, letto, contesto, voce()?.data ?? null);
    await desideri.put(documento.id, documento.dati);
    if (ancoraQui()) avvisa(nota ?? "");
  };

  // The buttons for the list say what goes in: «Aggiungi chiavi e dischi alla lista»; for an
  // entry already there, «Togli dalla lista» and, with other types pressed, «Segui …».
  const perLaLista = el("div", { className: "per-la-lista" });
  const occupata = async (lavoro) => {
    const premuto = document.activeElement?.dataset?.fuoco;
    // Un secondo tocco mentre il primo è in corso non deve rifare la stessa cosa.
    for (const b of perLaLista.querySelectorAll("button")) b.disabled = true;
    try {
      await lavoro();
    } catch (errore) {
      // «Evita» che non riesce ha già il suo messaggio; il resto sono scritture della lista.
      avvisa(errore.message.startsWith("Non sono riuscito a evitare") ? errore.message : `La lista non è stata salvata: ${errore.message}`, true);
    } finally {
      for (const b of perLaLista.querySelectorAll("button")) b.disabled = false;
      // A question closed, or a button gone, leaves the focus nowhere: back on the button
      // that was pressed, or on the one that took its place.
      if (premuto && ancoraQui() && document.activeElement === document.body) (conFuoco(premuto) ?? conFuoco("lista"))?.focus();
    }
  };
  const cosa = typesLabel(scelta.tipi);
  const disegnaPerLaLista = () => {
    const salvata = voce();
    const stessiTipi = salvata && tipiDellaVoce(salvata.data).join() === scelta.tipi.join();
    perLaLista.replaceChildren(...(salvata
      ? [
          stessiTipi ? "" : bottone("contorno", `Segui ${cosa}`, () => occupata(aggiungi), { fuoco: "segui" }),
          bottone("contorno", "Togli dalla lista", () => occupata(() => togli(idVoce)), { fuoco: "lista" }),
        ]
      : [bottone("contorno", `Aggiungi ${cosa} alla lista`, () => occupata(aggiungi), { fuoco: "lista" })]));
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
    // Whoever was on a button that goes away («Segui …», once followed) moves on to the one that stays.
    const dentro = perLaLista.contains(document.activeElement);
    conIlFuoco(disegnaPerLaLista);
    if (dentro && !perLaLista.contains(document.activeElement)) conFuoco("lista")?.focus();
  });
  vista.replaceChildren(el("article", { className: "scheda" },
    torna, testata, prodotto.edizioni.length > 1 ? edizioni : "", gettoni.length > 1 ? tipiOfferta : "", prezzo, tutte.length ? mostra : "", elenco, fotografia));
  conFuoco(fuoco)?.focus();
}

// How to leave the game sheet on screen: back where it was opened from (onBack, Esc).
let ritornoScheda = null;

/**
 * Back from a game sheet: to where it was opened from, with the focus on that game. The
 * button is there only for apps without onBack.
 */
function bottoneIndietro(gioco, indietro) {
  ritornoScheda = () => {
    indietro();
    conFuoco(`apri:${gioco.pagina}`)?.focus();
  };
  return conOnBack ? "" : bottone("quieto", "Indietro", ritornoScheda, { fuoco: "indietro" });
}

/**
 * The sheet of a game in the list, drawn at once from its saved document while the fresh
 * page is on its way (saved.js): the price block as it was saved, no actions yet. Returns
 * `failed`, which says on the sheet that the fresh prices did not arrive.
 */
function showSaved(gioco, dati, indietro) {
  const sheet = savedSheet(dati, contesto);
  const header = sheetHeader(sheet.title, coverKey(dati), descrizione(gioco), `Edizione ${sheet.edition}`);

  // Prices computed for another country or with other marks on the shops: price and source
  // only, without the comparison, as the list row does.
  const price = el("section", { className: "prezzo" });
  const labels = sheet.stale
    ? [el("em", { className: "etichetta", textContent: sheet.stale })]
    : sheet.best ? useLabels(sheet.best, sheet.activation, sheet.best.lingua) : [];
  const worth = sheet.stale ? [] : worthIt(dati);
  if (sheet.best) {
    price.append(...priceLines(sheet.best, ...labels), sheet.stale ? "" : confronto(sheet.best, sheet.official),
      worth.length ? el("p", { className: "conviene" }, ...worth) : "");
  } else {
    price.append(el("p", { className: "nota", textContent: `${noKeyText(sheet.stale, tipiDellaVoce(dati))}.` }), labels.length ? el("p", { className: "stato-chiave" }, ...labels) : "");
  }

  const readAt = quando(sheet.readAt);
  // Empty while the fresh prices arrive (at most the 5 seconds of the queue): it says only
  // why they are missing, if they do not arrive.
  const note = el("p", { className: "nota", hidden: true });
  // A late answer for a sheet opened before must not draw over this one (see `ancoraQui`).
  schedaAperta = null;
  cambiaVista("scheda", () => {});
  vista.replaceChildren(el("article", { className: "scheda" }, bottoneIndietro(gioco, indietro), header, price, note));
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
 * Opens a game's sheet by reading its page. `salvato`: the list document, when the game
 * comes from the list; the sheet shows it at once while the page arrives.
 */
function apriScheda(gioco, indietro, edizioneVoluta = null, salvato = null) {
  return chiedi(`Leggo i prezzi di «${gioco.titolo}»…`, async (attuale) => {
    const saved = salvato ? showSaved(gioco, salvato, indietro) : null;
    try {
      // From the results nothing is on screen while the turn comes: the countdown says how
      // long. If the app's pace refuses the request, it starts again from the app's time
      // and the request is made once more by itself.
      const counting = (ms) => !saved && attuale() && ms >= 500 && startCountdown(gioco.titolo, ms);
      counting(await coda.userWait());
      const html = await retryOnPace(() => pagina(gioco.pagina, { priorita: true, utile: attuale }), { onWait: counting, still: attuale });
      if (html === undefined) return;
      const prodotto = leggiProdotto(html);
      // The shops not seen before go to the archive, so the prices below know their names.
      await keepShops(prodotto).catch(() => {});
      // Se il gioco è già in lista, i prezzi appena letti aggiornano anche la lista.
      aggiornatore.registra(gioco.pagina, prodotto).then(() => ridisegna());
      if (!attuale()) return;
      const edizione = prodotto.edizioni.some((e) => e.id === edizioneVoluta) ? edizioneVoluta : edizionePredefinita(prodotto);
      if (!edizione) throw Object.assign(new Error(`Al momento «${gioco.titolo}» non ha offerte.`), { noOffers: true });
      // Whoever waited on the saved sheet's «Indietro» stays there.
      const fuoco = document.activeElement?.dataset?.fuoco === "indietro" ? "indietro" : "titolo";
      mostraScheda(gioco, prodotto, edizione, new Date(), indietro, fuoco);
      avvisa(edizioneVoluta && edizione !== edizioneVoluta ? "L'edizione che avevi in lista non ha offerte in questo momento: ecco un'altra edizione." : "");
    } catch (errore) {
      if (saved && attuale()) saved.failed(errore, () => apriScheda(gioco, indietro, edizioneVoluta, latestSaved(salvato)));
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

function rigaLista(voce) {
  const { data } = voce;
  const tipi = tipiDellaVoce(data);
  const gioco = rigaGioco(
    { titolo: data.titolo, copertina: covers.get(coverKey(data)), key: coverKey(data), dettaglio: [data.edizione.nome, data.piattaforma.nome, onlyKeys(tipi) ? "" : typesLabel(tipi)].filter(Boolean).join(", ") },
    () => apriScheda(giocoDaDocumento(data), apriLista, data.edizione.id, data),
    `apri:${data.pagina}:${voce.id}`,
  );

  const prezzo = el("div", { className: "prezzo-riga" });
  // I prezzi valgono per chi comprava quando sono stati calcolati: finché una voce non è
  // stata riaggiornata per questo paese e questi segni sui negozi non dice nulla
  // sull'attivazione, e avverte che è da riaggiornare.
  const stale = staleLabel(data, contesto);
  const perQuestoPaese = !stale;
  if (data.migliore) {
    prezzo.append(el("b", { textContent: euro(data.migliore.centesimi) }), el("span", { textContent: data.migliore.negozio }));
    const r = risparmio(data.migliore, data.ufficiale);
    if (r && r.centesimi > 0) {
      const barra = el("div", { className: "barra" }, el("div", { className: "barra-piena" }));
      barra.firstChild.style.width = `${100 - r.percento}%`;
      prezzo.append(barra, el("span", { textContent: `${r.percento}% in meno di ${data.ufficiale.negozio}` }));
    }
  } else {
    prezzo.append(el("span", { textContent: noKeyText(stale, tipi) }));
  }

  const etichette = el("div", { className: "etichette" });
  if (stale) etichette.append(el("span", { textContent: stale }));
  if (perQuestoPaese && data.migliore) etichette.append(...useLabels(data.migliore, data.migliore.attivabile, data.migliore.lingua));
  if (perQuestoPaese) etichette.append(...worthIt(data));

  const errore = aggiornatore.errore(voce.id);
  const inCorso = aggiornatore.inCorso(data.pagina);
  const situazione = el("span", {
    className: errore && !inCorso ? "errore" : "",
    textContent: inCorso ? "Aggiorno…" : errore ? `Non aggiornato: ${errore}` : `Prezzi di ${quando(data.aggiornato)}`,
  });
  const piede = el("div", { className: "piede" }, situazione,
    bottone("quieto", "Aggiorna", () => aggiorna(aggiornatore.aggiornaPagina(data.pagina, { priorita: true })), {
      fuoco: `aggiorna:${voce.id}`, etichetta: `Aggiorna i prezzi di ${data.titolo}`,
    }),
    bottone("quieto", "Togli", () => togli(voce.id).catch((errore) => avvisa(`La lista non è stata salvata: ${errore.message}`, true)), {
      fuoco: `togli:${voce.id}`, etichetta: `Togli ${data.titolo} dalla lista`,
    }));
  return el("li", { className: "voce" }, gioco, prezzo, etichette.childNodes.length ? etichette : "", piede);
}

/** Removes an entry (rows: errors said here; the sheet handles its own). */
function togli(id) {
  const voce = lista.find((v) => v.id === id);
  return desideri.delete(id).then(() => dropCover(voce, id));
}

/**
 * The cover of a game this device removed, when no other edition of it stays in the list.
 * Only here: a cover is never deleted because a list from another device has not arrived yet.
 */
function dropCover(voce, id) {
  const key = coverKey(voce?.data);
  if (!key || lista.some((v) => v.id !== id && coverKey(v.data) === key)) return;
  coverRequests?.forget(key);
  copertine.delete(key).catch(() => {});
}

// Il filtro in cima alla lista: solo i giochi che conviene comprare dal negozio ufficiale o da un preferito.
let soloOccasioni = false;

function disegnaLista() {
  if (!lista.length) {
    vista.replaceChildren(el("p", { className: "nota", textContent: "La lista è vuota. Cerca un gioco qui sopra e aggiungilo: vedrai dove costa meno." }));
    return;
  }
  const mostrate = soloOccasioni ? lista.filter((voce) => voce.data?.occasione && !daRileggere(voce.data, contesto)) : lista;
  const righe = mostrate.map((voce) => {
    try {
      return rigaLista(voce);
    } catch {
      // Un documento di forma inattesa (scritto da una versione diversa) non deve nascondere gli altri.
      return el("li", { className: "voce" }, el("span", { textContent: "Una voce della lista non è leggibile." }),
        bottone("quieto", "Togli", () => togli(voce.id), { fuoco: `togli:${voce.id}` }));
    }
  });
  const totale = lista.reduce((somma, v) => somma + (v.data?.migliore?.centesimi ?? 0), 0);
  const occupato = aggiornatore.occupato();
  const tutto = bottone("quieto", "Aggiorna tutto", () => aggiorna(aggiornatore.aggiornaTutte()), { fuoco: "tutto" });
  tutto.disabled = occupato;
  vista.replaceChildren(
    el("header", { className: "intestazione" },
      el("div", {},
        el("h1", { textContent: "La tua lista" }),
        el("p", { textContent: `${lista.length === 1 ? "1 gioco" : `${lista.length} giochi`}, ${euro(totale)} ai prezzi migliori` }),
        occupato ? el("p", { className: "nota", textContent: "Aggiorno i prezzi, una pagina ogni 5 secondi…" }) : ""),
      tutto),
    filtroOccasioni(),
    righe.length
      ? el("ul", { className: "giochi" }, ...righe)
      : el("p", { className: "nota", textContent: "In questo momento nessun gioco della lista conviene comprarlo dal negozio ufficiale o da un preferito." }),
  );
}

function filtroOccasioni() {
  const casella = el("input", { type: "checkbox", checked: soloOccasioni });
  casella.dataset.fuoco = "filtro";
  casella.addEventListener("change", () => {
    soloOccasioni = casella.checked;
    ridisegna();
  });
  return el("label", { className: "filtro" }, casella, "Solo quelle che convengono");
}

/** Va alla lista (navigazione): da qui in poi le risposte di ricerche e schede non servono più. */
function apriLista() {
  richiesta++;
  cambiaVista("lista", () => conIlFuoco(disegnaLista));
  avvisa("");
  disegnaLista();
}

// Covers of the saved games (copertine.js): asked from the app with personal.net.image, in the
// queue as automatic requests, redrawn small on a canvas. Older apps have no net.image: the
// rows keep their empty frame.
const loadImage = (url) => {
  const img = dataImage(new Image(), url);
  return img.decode().then(() => img);
};
function drawImage(img, width, height, type, quality) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  canvas.getContext("2d").drawImage(img, 0, 0, width, height);
  return canvas.toDataURL(type, quality);
}
const coverRequests =
  typeof personal.net.image === "function"
    ? createCovers({
        queue: coda,
        image: (url) => personal.net.image(url),
        trusted: immagineFidata,
        shrink: (url) => shrink(url, { load: loadImage, draw: drawImage }),
        save: (key, doc) => copertine.put(key, doc),
        // Still in the list, and the background updates not stopped by the site.
        wanted: (key) => !aggiornatore.stopped() && lista.some((v) => coverKey(v.data) === key),
      })
    : null;

/**
 * Asks for the missing covers of the list, behind the price pages already queued. A cover
 * document that is not a valid one (from a sync or a backup) counts as missing: the new one
 * replaces it.
 */
function syncCovers() {
  if (!coverRequests) return;
  for (const voce of lista) if (!covers.has(coverKey(voce.data))) coverRequests.request(voce.data);
}

// A ogni cambiamento della lista (anche da un altro dispositivo) si rilegge e si ridisegna.
let letture = 0;
desideri.onChange(async () => {
  const questa = ++letture;
  try {
    const nuova = await desideri.list();
    if (questa !== letture) return;
    lista = nuova;
    ridisegna();
    syncCovers();
  } catch {
    // La lista a schermo resta quella di prima: il prossimo cambiamento la rilegge.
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
    for (const img of document.querySelectorAll("img.copertina[data-cover]:not([src])")) showCover(img, covers.get(img.dataset.cover));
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
// The covers go after the price pages just queued: the prices come first.
syncCovers();
