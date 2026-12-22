// Lettura delle pagine di Allkeyshop e calcoli sui prezzi: solo funzioni pure,
// senza DOM né SDK, così girano uguali nel riquadro e nei test con Node.
//
// Le pagine del sito incorporano i loro dati in variabili JavaScript
// (`var cataloginitjs = {…}`, `var gamePageTrans = {…}`): leggiamo quelle. Tutto
// ciò che arriva dal sito è testo scritto da altri: indirizzi, numeri e forme si
// controllano qui, prima che finiscano nell'interfaccia o nell'archivio.

import { counts, isOfficialId, isOfficialName, marksKey, plain, preferred, readKey, usable } from "./negozi.js";
import { occasione } from "./occasioni.js";
import { linguaOfferta, statoOfferta } from "./regioni.js";
import { cleanTypes, matchesTypes, offerType } from "./tipi.js";

export const SITO = "https://www.allkeyshop.com";
const IMMAGINI = "https://cdn.allkeyshop.com";

/** The error of a page whose shape is not the one the skill reads. */
export function cambiata(dettaglio) {
  const errore = new Error(`La pagina di Allkeyshop è cambiata (${dettaglio}): la skill va aggiornata.`);
  errore.paginaCambiata = true;
  return errore;
}

/** Esegue una lettura: una forma inattesa dei dati diventa «pagina cambiata», non un errore tecnico. */
function leggendo(cosa, lettura) {
  try {
    return lettura();
  } catch (errore) {
    throw errore.paginaCambiata ? errore : cambiata(`${cosa} non leggibili`);
  }
}

/** L'oggetto JSON assegnato a `var <nome> = {…}` dentro una pagina. */
export function estraiOggetto(html, nome) {
  const inizio = html.indexOf(`var ${nome} = {`);
  if (inizio < 0) throw cambiata(`manca ${nome}`);
  const da = html.indexOf("{", inizio);
  let livello = 0;
  let inStringa = false;
  for (let i = da; i < html.length; i++) {
    const c = html[i];
    if (inStringa) {
      if (c === "\\") i++;
      else if (c === '"') inStringa = false;
    } else if (c === '"') inStringa = true;
    else if (c === "{") livello++;
    else if (c === "}" && --livello === 0) {
      try {
        return JSON.parse(html.slice(da, i + 1));
      } catch {
        throw cambiata(`${nome} non è leggibile`);
      }
    }
  }
  throw cambiata(`${nome} è incompleto`);
}

// ---- Indirizzi --------------------------------------------------------------

const indirizzo = (testo) => {
  try {
    return new URL(testo);
  } catch {
    return null;
  }
};

/**
 * Una pagina del blog del sito (le uniche che la skill può leggere), o `null`. Vale anche per
 * gli indirizzi che tornano dall'archivio: prima di ogni richiesta si ripassa da qui. Fuori
 * restano `/api/`, le pagine di servizio del blog e i percorsi con barre scritte in codice.
 */
export function paginaDelSito(link) {
  const url = indirizzo(link);
  if (!url || url.origin !== SITO || !url.pathname.startsWith("/blog/")) return null;
  const percorso = url.pathname.toLowerCase();
  if (/%2f|%5c|\\/.test(percorso) || /^\/blog\/(wp-admin|wp-json)(\/|$)/.test(percorso)) return null;
  return url.href;
}

/** Un'immagine dal CDN del sito o dalla cartella delle immagini del blog, o `null`. */
export function immagineFidata(src) {
  const url = indirizzo(src);
  if (!url) return null;
  const delBlog = url.origin === SITO && url.pathname.startsWith("/blog/wp-content/uploads/");
  return url.origin === IMMAGINI || delBlog ? url.href : null;
}

/** Only an image of the CDN, which is outside the pace of www: the cover of a game chosen in the site leaves at once. */
export function cdnImage(src) {
  const url = indirizzo(src);
  return url && url.origin === IMMAGINI ? url.href : null;
}

// ---- Ricerca ----------------------------------------------------------------
// The skill opens `urlRicerca` in the site (sito.js). Reading the results (`leggiRicerca`,
// `readMoreResults`, `mergeResults`) is kept but not used: since 17/12/2026 the page has none.

const voce = (id, nome) => ({ id: String(id), nome: String(nome ?? id) });
/** Un elenco di filtri: se il sito cambia forma resta vuoto, senza far fallire la ricerca. */
const elenco = (lettura) => {
  try {
    return lettura();
  } catch {
    return [];
  }
};
const voci = (mappa) => Object.values(mappa).map((v) => voce(v.slug, v.name));
const gruppo = (tags, slug) => tags.find((g) => g.slug === slug).tags.map((t) => voce(t.slug, t.name));

/** L'indirizzo della pagina di ricerca. `filtri`: { piattaforma, tipo, genere, giocatori }, con gli id del sito. */
export function urlRicerca(testo, filtri = {}, page = 1) {
  const parametri = new URLSearchParams({ search_name: testo.trim() });
  const aggiungi = (nome, valore) => valore && parametri.set(nome, valore);
  aggiungi("operating_systems", filtri.piattaforma);
  aggiungi("type", filtri.tipo);
  aggiungi("top_level_genres_tags", filtri.genere);
  aggiungi("players_tags", filtri.giocatori);
  // The next results come from the same HTML page (never /api/, which robots.txt forbids).
  if (page > 1) parametri.set("pagenum", String(page));
  return `${SITO}/blog/products/?${parametri}`;
}

/**
 * Dalla pagina di ricerca: i risultati leggibili, quanti sono in tutto e i filtri del sito.
 * Also which page of results this is (`page`) and how many there are (`pages`).
 */
export function leggiRicerca(html) {
  const dati = estraiOggetto(html, "cataloginitjs").appData;
  return leggendo("i risultati", () => {
    const risposta = Object.values(dati.cachedQueries).find((r) => Array.isArray(r?.products));
    if (!risposta) throw cambiata("mancano i risultati");

    const risultati = risposta.products
      .map((p) => ({
        id: p.id,
        titolo: String(p.name ?? ""),
        pagina: paginaDelSito(p.link),
        tipo: String(p.type ?? ""),
        piattaforma: voce(p.operating_system?.id ?? "", p.operating_system?.name ?? ""),
        immagine: immagineFidata(p.assets?.cover),
      }))
      // L'id finisce nell'id dei documenti della lista: deve essere un numero intero.
      .filter((r) => r.pagina && Number.isSafeInteger(r.id));

    // Which page of results this is, and how many there are: one, if the site does not say.
    const wholeNumber = (valore) => (Number.isSafeInteger(valore) && valore >= 1 ? valore : 1);
    const page = wholeNumber(risposta.pagination?.pagenum);
    return {
      risultati,
      page,
      pages: Math.max(page, wholeNumber(risposta.pagination?.total_pages)),
      totale: Number(risposta.pagination?.total ?? risposta.products.length),
      filtri: {
        piattaforme: elenco(() => voci(dati.operatingSystems)),
        tipi: elenco(() => voci(dati.productTypes)),
        generi: elenco(() => gruppo(dati.tags, "top_level_genres")),
        giocatori: elenco(() => gruppo(dati.tags, "players")),
      },
    };
  });
}

/**
 * Page `page` of a search (`urlRicerca(…, page)`). If the site answers with another page, it
 * has ignored the parameter: an error with `pageIgnored`, so the skill stops asking for more.
 */
export function readMoreResults(html, page) {
  const read = leggiRicerca(html);
  if (read.page !== page) {
    throw Object.assign(new Error("Allkeyshop non dà altri risultati per questa ricerca."), { pageIgnored: true });
  }
  return read;
}

/** The results already shown followed by the new ones, without a game twice. */
export function mergeResults(shown, more) {
  const ids = new Set(shown.map((r) => r.id));
  return [...shown, ...more.filter((r) => !ids.has(r.id) && ids.add(r.id))];
}

// ---- Pagina prodotto --------------------------------------------------------

const centesimi = (euro) => (typeof euro === "number" ? Math.round(euro * 100) : NaN);

/**
 * Un nome scritto dal sito (negozio, regione, edizione) come lo mostriamo: senza caratteri
 * di controllo o invisibili, senza virgolette basse (le usano i nostri testi per citarlo),
 * con gli spazi ridotti a uno e al massimo 60 caratteri.
 */
const nomeDelSito = (testo) =>
  [...String(testo ?? "").normalize("NFKC").replace(/[\p{Cc}\p{Cf}«»]/gu, " ").replace(/\s+/g, " ").trim()].slice(0, 60).join("").trim();

/** A sentence of the site, only to be searched for region words: plain text, 300 characters at most. */
const frase = (testo) => (typeof testo === "string" ? testo.replace(/[\p{Cc}\p{Cf}]/gu, " ").slice(0, 300) : "");

function immagineDellaPagina(html) {
  for (const [meta] of html.matchAll(/<meta\b[^>]*>/g)) {
    if (/\bproperty="og:image"/.test(meta)) return immagineFidata(meta.match(/\bcontent="([^"]*)"/)?.[1]);
  }
  return null;
}

/**
 * Dalla pagina prodotto: immagine, edizioni in vendita (`edizioni`), tutte quelle che il
 * sito conosce (`edizioniNote`) e le offerte disponibili, con i prezzi in centesimi.
 * A 0.01 with `originalPrice` 0 on an official store is free (`centesimi` 0, `gratis` true).
 * A 0.02 with `originalPrice` 0.02 is the site's mark ("--€") for an offer without a price: not
 * an offer, it goes in `segnaposto` (`{ id, negozio, edizione }`), and its edition is on sale.
 */
export function leggiProdotto(html) {
  const dati = estraiOggetto(html, "gamePageTrans");
  return leggendo("le offerte", () => {
    if (!Array.isArray(dati.prices)) throw cambiata("mancano le offerte");

    const disponibili = dati.prices.filter((o) => o.dispo);
    const isPlaceholder = (o) => o.price === 0.02 && o.originalPrice === 0.02;
    const segnaposto = disponibili
      .filter((o) => isPlaceholder(o) && Number.isSafeInteger(o.id))
      .map((o) => ({ id: o.id, negozio: nomeDelSito(o.merchantName), edizione: String(o.edition) }))
      .filter((s) => s.negozio);
    const offerte = disponibili
      // Id e negozio finiscono nel link dell'offerta: devono essere numeri interi.
      .filter((o) => !isPlaceholder(o) && Number.isSafeInteger(o.id) && Number.isSafeInteger(o.merchant))
      .map((o) => ({
        id: o.id,
        centesimi: centesimi(o.price),
        negozio: nomeDelSito(o.merchantName),
        idNegozio: o.merchant,
        edizione: String(o.edition),
        regione: nomeDelSito(dati.regions?.[o.region]?.filter_name),
        // The site's sentence about the region: read only when the label names none.
        frase: frase(dati.regions?.[o.region]?.region_short_description),
        // Where the key is activated (`steam`, `playstation-store`…), as the site writes it.
        attivazione: typeof o.activationPlatform === "string" ? o.activationPlatform : "",
        // Il coupon resta com'è: finisce nel link dell'offerta, che il sito vuole intatto.
        coupon: typeof o.voucher_code === "string" && o.voucher_code ? o.voucher_code : null,
        account: Boolean(o.account),
        // Solo ciò che il sito segna proprio come negozio della piattaforma: da qui dipende
        // quale paese vale per l'offerta. And only an official store of the skill (negozi.js):
        // the other stores the site marks so are key shops.
        ufficiale: o.isFirstParty === true && isOfficialName(nomeDelSito(o.merchantName)),
        // The site's own mark, kept also for a store that is a key shop for the skill: with a
        // country in the name it says where the store sells (regioni.js, `soldIn`).
        firstParty: o.isFirstParty === true,
        // Un disco spedito a casa («This is not a downloadable product»), non una chiave.
        fisico: o.activationPlatform === "physical-medium",
        // The site's 0.01 with an original price of 0: free, only on an official store (below).
        gratis: o.price === 0.01 && o.originalPrice === 0,
      }))
      .map((o) => {
        const gratis = o.gratis && o.ufficiale;
        return { ...o, gratis, centesimi: gratis ? 0 : o.centesimi, tipo: offerType(o) };
      })
      // Senza il nome del negozio un'offerta non si può né mostrare né evitare.
      .filter((o) => Number.isSafeInteger(o.centesimi) && (o.centesimi > 0 || o.gratis) && o.negozio);
    if (disponibili.length && !offerte.length && !segnaposto.length) throw cambiata("prezzi non leggibili");

    const inVendita = new Set([...offerte, ...segnaposto].map((o) => o.edizione));
    const edizioniNote = Object.entries(dati.editions ?? {}).map(([id, e]) => voce(id, nomeDelSito(e.name) || id));
    const edizioni = edizioniNote.filter((e) => inVendita.has(e.id));
    if ((offerte.length || segnaposto.length) && !edizioni.length) throw cambiata("mancano le edizioni");

    return { immagine: immagineDellaPagina(html), edizioni, edizioniNote, offerte, segnaposto };
  });
}

/**
 * L'edizione proposta all'apertura della scheda: una con offerte vere, la Standard se ne ha,
 * altrimenti la prima che ne ha; senza offerte vere, la Standard, altrimenti la prima in vendita.
 */
export function edizionePredefinita(prodotto) {
  const conOfferte = prodotto.edizioni.filter((e) => prodotto.offerte.some((o) => o.edizione === e.id));
  const standard = (elenco) => elenco.find((e) => e.nome === "Standard");
  return (standard(conOfferte) ?? conOfferte[0] ?? standard(prodotto.edizioni) ?? prodotto.edizioni[0])?.id ?? null;
}

/**
 * True if the edition has at least one placeholder: the game is not out yet for that edition,
 * even when it already has preorders with a price.
 */
export const inArrivo = (prodotto, edizione) => (prodotto.segnaposto ?? []).some((s) => s.edizione === edizione);

// `sort` è stabile: a parità di prezzo resta l'ordine del sito.
const perPrezzo = (offerte) => [...offerte].sort((a, b) => a.centesimi - b.centesimi);

/** Tutte le offerte di un'edizione, dalla più economica. */
export function altriPrezzi(prodotto, edizione) {
  return perPrezzo(prodotto.offerte.filter((o) => o.edizione === edizione));
}

// Chi compra («contesto»): `{ paese, soglia, segni, nomi }`. Il paese è un codice di due
// lettere, `soglia` i centesimi entro cui conviene l'ufficiale o un preferito, `segni` il
// valore dell'impostazione «Negozi» (negozi.js), `nomi` i nomi dei negozi dell'archivio per
// id. Arrivano dall'app e dall'archivio della skill.
//
// Che cosa si chiede a una pagina («scelta»): `{ edizione, tipi, piattaforma }`: l'edizione,
// i tipi di offerta seguiti (tipi.js) e la piattaforma della pagina, con l'id del sito.

/** La scelta per la pagina di un gioco. */
export function sceltaDi(gioco, edizione, tipi) {
  return { edizione, tipi: cleanTypes(tipi), piattaforma: gioco.piattaforma?.id ?? "" };
}

/** Le offerte dell'edizione tra i tipi seguiti, dalla più economica. */
export function seguite(prodotto, scelta) {
  return altriPrezzi(prodotto, scelta.edizione).filter((o) => matchesTypes(o, scelta.tipi));
}

/**
 * L'offerta più economica tra i tipi seguiti che l'utente può usare, o `null`: non di un
 * negozio evitato o ignorato, e non di una regione che nel suo paese non si attiva. Una
 * regione non chiara resta in gara («da verificare»): lo dirà l'etichetta.
 */
export function migliorOfferta(prodotto, scelta, contesto) {
  return seguite(prodotto, scelta).find((o) => usable(o, scelta, contesto)) ?? null;
}

/**
 * Il prezzo sul negozio ufficiale, per chi compra: tra gli ufficiali che contano (negozi.js)
 * e che nel paese si possono usare, il più economico. `null` se non ne resta nessuno.
 */
export function prezzoUfficiale(prodotto, scelta, contesto) {
  return seguite(prodotto, scelta).find((o) => counts(o, scelta, contesto) && usable(o, scelta, contesto)) ?? null;
}

/**
 * Per ogni negozio preferito che vende l'edizione, la sua offerta più economica tra i tipi
 * seguiti che l'utente può usare. Dalla più economica.
 */
export function prezziPreferiti(prodotto, scelta, contesto) {
  const visti = new Set();
  return seguite(prodotto, scelta).filter((o) =>
    preferred(o, contesto) && usable(o, scelta, contesto) && !visti.has(o.idNegozio) && visti.add(o.idNegozio));
}

/**
 * Quanto si risparmia rispetto al negozio ufficiale: `null` se manca uno dei due prezzi,
 * negativo se il negozio ufficiale costa meno. Also `null` for a free best price.
 */
export function risparmio(migliore, ufficiale) {
  if (!migliore || !ufficiale || ufficiale.centesimi <= 0 || migliore.centesimi <= 0) return null;
  const differenza = ufficiale.centesimi - migliore.centesimi;
  return { centesimi: differenza, percento: Math.round((differenza / ufficiale.centesimi) * 100) };
}

/** Il link di Allkeyshop che porta all'offerta, con il coupon (va lasciato com'è: lo chiede il sito). */
export function linkOfferta(offerta) {
  const parametri = new URLSearchParams({ locale: "en", merchant: String(offerta.idNegozio) });
  if (offerta.coupon) parametri.set("coupon", offerta.coupon);
  return `${SITO}/redirection/offer/eur/${offerta.id}?${parametri}`;
}

// ---- La lista ---------------------------------------------------------------

const testo = (valore) => (typeof valore === "string" && valore ? valore : null);

/**
 * Il documento che la skill salva per un gioco in lista (raccolta `desideri`), e che i
 * connettori leggeranno: i campi sono descritti nel README. I prezzi valgono per chi compra
 * (`contesto`) e per i tipi seguiti (`scelta`), e il documento se lo ricorda. `precedente` è
 * il documento che questo sostituisce: se ne conservano `aggiunto`, `gruppo` e, finché vale,
 * l'occasione. Un'edizione che il sito conosce ma che non ha offerte resta in lista senza
 * prezzi; una che non esiste più è un errore.
 */
export function documentoDesiderio(gioco, prodotto, scelta, adesso, contesto, precedente = null) {
  const edizione = [...prodotto.edizioni, ...prodotto.edizioniNote].find((e) => e.id === scelta.edizione);
  if (!edizione) throw new Error("Questa edizione non c'è più su Allkeyshop.");
  const migliore = migliorOfferta(prodotto, scelta, contesto);
  const ufficiale = prezzoUfficiale(prodotto, scelta, contesto);
  const attivabile = (o) => statoOfferta(o, contesto.paese);
  const preferiti = prezziPreferiti(prodotto, scelta, contesto).map((o) => ({
    negozio: o.negozio, centesimi: o.centesimi, link: linkOfferta(o), attivabile: attivabile(o), tipo: o.tipo,
  }));
  const quando = adesso.toISOString();
  return {
    id: `${gioco.id}-${scelta.edizione}`,
    dati: {
      prodotto: gioco.id,
      titolo: gioco.titolo,
      piattaforma: gioco.piattaforma,
      tipo: gioco.tipo,
      edizione,
      pagina: gioco.pagina,
      immagine: gioco.immagine ?? prodotto.immagine,
      valuta: "EUR",
      paese: contesto.paese,
      // Created at the first save and never computed again: it ties the platforms of a game.
      // A platform added to a block takes the block's (`gioco.gruppo`, piattaforme.js).
      gruppo: testo(precedente?.gruppo) ?? testo(gioco.gruppo) ?? String(gioco.id),
      tipi: scelta.tipi,
      negozi: marksKey(contesto.segni, scelta.piattaforma),
      migliore: migliore && {
        centesimi: migliore.centesimi, negozio: migliore.negozio, regione: migliore.regione, coupon: migliore.coupon,
        link: linkOfferta(migliore), attivabile: attivabile(migliore), tipo: migliore.tipo, lingua: linguaOfferta(migliore),
        ...(migliore.gratis ? { gratis: true } : {}),
      },
      ufficiale: ufficiale && {
        centesimi: ufficiale.centesimi, negozio: ufficiale.negozio, link: linkOfferta(ufficiale), ...(ufficiale.gratis ? { gratis: true } : {}),
      },
      preferiti,
      occasione: occasione(precedente?.occasione, migliore, ufficiale, preferiti, contesto.soglia, adesso),
      // Present only when the edition has a placeholder, also when it has a price.
      ...(inArrivo(prodotto, scelta.edizione) ? { inArrivo: true } : {}),
      aggiornato: quando,
      aggiunto: precedente?.aggiunto ?? quando,
      // The platform the user chose for the cost of the list (costo.js): kept, never created here.
      ...(precedente?.conta === true ? { conta: true } : {}),
    },
  };
}

/** Il gioco di una voce della lista, nella forma dei risultati di ricerca, with its block. */
export function giocoDaDocumento(dati) {
  return {
    id: dati.prodotto, titolo: dati.titolo, pagina: dati.pagina, tipo: dati.tipo,
    piattaforma: dati.piattaforma, immagine: dati.immagine, gruppo: testo(dati.gruppo),
  };
}

/** I tipi che una voce segue; una voce scritta prima che esistessero segue le chiavi. */
export const tipiDellaVoce = (dati) => cleanTypes(dati?.tipi);


const VALIDITA_MS = 12 * 60 * 60 * 1000;
const normaNegozio = (nome) => (typeof nome === "string" ? plain(nome) : "");

/**
 * Che cosa cambia per una voce tra i segni con cui è stata calcolata e quelli di adesso:
 * `null` se va riletta dal sito, altrimenti i nomi dei negozi che non sono più preferiti
 * (anche nessuno). Senza una richiesta si può dire solo di un negozio che esce: uno evitato
 * che non era il prezzo migliore, o un preferito che non lo è più. Un negozio che entra (un
 * nuovo preferito, uno non più evitato) o un negozio PC che cambia possono cambiare i prezzi.
 */
function usciti(dati, { segni, nomi }) {
  const prima = readKey(dati.negozi);
  const adesso = readKey(marksKey(segni, dati.piattaforma?.id));
  if (!prima) return null;
  const fuori = [];
  for (const id of new Set([...prima.keys(), ...adesso.keys()])) {
    const [era, ora] = [prima.get(id), adesso.get(id)];
    if (era === ora) continue;
    const nome = normaNegozio(nomi?.get(id));
    if (isOfficialId(id) || ora === "yes" || era === "no" || !nome) return null;
    if (ora === "no" && [dati.migliore, dati.ufficiale].some((o) => normaNegozio(o?.negozio) === nome)) return null;
    fuori.push(nome);
  }
  return fuori;
}

/**
 * Vero se il prezzo migliore di una voce è di un negozio che l'utente ora evita. Per nome: il
 * documento non ricorda l'id del negozio.
 */
export function miglioreEvitato(dati, { segni, nomi }) {
  const nome = normaNegozio(dati?.migliore?.negozio);
  const marks = readKey(marksKey(segni, ""));
  return Boolean(nome) && [...(nomi ?? [])].some(([id, altro]) => marks.get(id) === "no" && normaNegozio(altro) === nome);
}

/**
 * Vero se i prezzi di una voce non valgono più per chi compra, e vanno riletti dal sito:
 * calcolati per un altro paese, scritti da una versione che non seguiva i tipi, o con segni
 * sui negozi che da allora sono cambiati in un modo che può cambiare i prezzi. Evitare un
 * negozio che non era il prezzo migliore non cambia nulla per la voce: non serve una richiesta.
 */
export function daRileggere(dati, contesto) {
  // Un documento che non si legge va rifatto dal sito, come uno calcolato per un altro paese.
  if (dati?.paese !== contesto.paese || !Array.isArray(dati.tipi)) return true;
  return usciti(dati, contesto) === null;
}

/**
 * Le voci della lista (`{ id, data }`) da riaggiornare: quelle con i prezzi più vecchi di 12
 * ore e quelle che non valgono più per chi compra. In the order given: the list's saved
 * order (ordine.js), fixed at the start of the round.
 */
export function daAggiornare(voci, adesso, contesto) {
  // Una data mancante, illeggibile o nel futuro vale come «mai aggiornata».
  const eta = (v) => {
    const passato = adesso - (Date.parse(v.data?.aggiornato) || 0);
    return passato >= 0 ? passato : Infinity;
  };
  return voci.filter((v) => eta(v) >= VALIDITA_MS || daRileggere(v.data, contesto));
}

/**
 * Il documento di una voce riallineato alle impostazioni senza rileggere i prezzi: i segni
 * che ricorda, i preferiti che non lo sono più, e l'occasione, che dipende anche dalla
 * soglia. `null` se non c'è nulla da cambiare, o se la voce va riletta dal sito (ci pensa
 * l'aggiornamento).
 */
export function riallineata(dati, contesto, adesso) {
  if (daRileggere(dati, contesto)) return null;
  const fuori = usciti(dati, contesto);
  const preferiti = (Array.isArray(dati.preferiti) ? dati.preferiti : []).filter((p) => !fuori.includes(normaNegozio(p?.negozio)));
  const nuova = {
    ...dati,
    negozi: marksKey(contesto.segni, dati.piattaforma?.id),
    preferiti,
    occasione: occasione(dati.occasione, dati.migliore, dati.ufficiale, preferiti, contesto.soglia, adesso),
  };
  return JSON.stringify(nuova) === JSON.stringify(dati) ? null : nuova;
}
