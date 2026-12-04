// The list as it is shown: blocks of platforms, the search on the title, the filters and the
// order. Pure functions, no DOM and no SDK. The order is saved (collection `impostazioni`,
// document `main`, field `ordine`) and is the same on every device; search and filters are
// not saved.

import { risparmio } from "./aks.js";
import { addedFirst, groupOf, shortName } from "./piattaforme.js";
import { cleanTypes, FILTERS } from "./tipi.js";

/** The orders of the list, in the order of the menu; the first is the default. */
export const ORDERS = [
  { id: "aggiunta", label: "Ultimi aggiunti" },
  { id: "prezzo", label: "Prezzo" },
  { id: "risparmio", label: "Risparmio" },
  { id: "titolo", label: "Titolo" },
  { id: "conviene", label: "«Conviene» per primi" },
];
/** A saved order as it is used: one of ORDERS, else the default (it may come from a sync or a backup). */
export const cleanOrder = (ordine) => (ORDERS.some((o) => o.id === ordine) ? ordine : ORDERS[0].id);

const price = (voce) => (Number.isSafeInteger(voce.data?.migliore?.centesimi) ? voce.data.migliore.centesimi : Infinity);
const added = (voce) => String(voce.data?.aggiunto ?? "");

/**
 * The entries grouped in blocks, `[{ gruppo, voci }]`: in each block the platforms from the
 * lowest price (without a price last), the blocks in the order their first entry has in
 * `lista`. An entry that cannot be read is a block of its own.
 */
export function blocks(lista) {
  const found = new Map();
  for (const voce of lista) {
    const key = groupOf(voce.data) ?? `voce:${voce.id}`;
    if (!found.has(key)) found.set(key, []);
    found.get(key).push(voce);
  }
  return [...found].map(([gruppo, voci]) => ({ gruppo, voci: [...voci].sort((a, b) => price(a) - price(b)) }));
}

/** A block's entry with the lowest price (the first one): what the block costs and how it sorts. */
export const lowest = (block) => block.voci[0];
/** The title of a block: that of the entry added first. */
export const blockTitle = (block) => addedFirst(block.voci)?.data?.titolo ?? "";

/** For the search on the title: without capitals and accents. */
const plain = (testo) => String(testo ?? "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();

/**
 * The options of the four filters, only those present in the list: the offer types the
 * entries follow, the shops of their best prices, their platforms and editions.
 * `[{ id, nome }]`, in the order of the menus.
 */
export function filterOptions(lista) {
  const dati = lista.map((v) => v.data).filter(Boolean);
  const types = new Set(dati.flatMap((d) => cleanTypes(d.tipi)));
  const unique = (values) => [...new Set(values.filter((v) => typeof v === "string" && v))].sort((a, b) => a.localeCompare(b, "it", { sensitivity: "base" }));
  const platforms = new Map(dati.filter((d) => typeof d.piattaforma?.id === "string" && d.piattaforma.id).map((d) => [d.piattaforma.id, shortName(d.piattaforma)]));
  return {
    tipi: FILTERS.filter((f) => types.has(f.id)).map((f) => ({ id: f.id, nome: f.label })),
    negozi: unique(dati.map((d) => d.migliore?.negozio)).map((n) => ({ id: n, nome: n })),
    piattaforme: [...platforms].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, "it")),
    edizioni: unique(dati.map((d) => d.edizione?.nome)).map((n) => ({ id: n, nome: n })),
  };
}

/**
 * True if an entry passes the search and the filters: `{ testo, tipo, negozio, piattaforma,
 * edizione }`, each empty for «all». The type is one the entry follows; the shop is that of
 * its best price.
 */
export function matches(dati, { testo = "", tipo = "", negozio = "", piattaforma = "", edizione = "" } = {}) {
  if (!dati) return !testo && !tipo && !negozio && !piattaforma && !edizione;
  return (!testo || plain(dati.titolo).includes(plain(testo)))
    && (!tipo || cleanTypes(dati.tipi).includes(tipo))
    && (!negozio || dati.migliore?.negozio === negozio)
    && (!piattaforma || dati.piattaforma?.id === piattaforma)
    && (!edizione || dati.edizione?.nome === edizione);
}

const savingOf = (block) => {
  const d = lowest(block).data;
  return risparmio(d?.migliore, d?.ufficiale)?.percento ?? -Infinity;
};
// When a block entered the list: when its first platform did.
const entered = (block) => block.voci.map(added).sort()[0] ?? "";
const byAdded = (a, b) => entered(b).localeCompare(entered(a));
const byTitle = (a, b) => blockTitle(a).localeCompare(blockTitle(b), "it", { sensitivity: "base" });

const COMPARE = {
  // The game that entered the list last, first: a block counts from its first platform.
  aggiunta: byAdded,
  prezzo: (a, b) => price(lowest(a)) - price(lowest(b)) || byAdded(a, b),
  risparmio: (a, b) => savingOf(b) - savingOf(a) || byAdded(a, b),
  titolo: (a, b) => byTitle(a, b) || byAdded(a, b),
};

/**
 * The list as it is shown: the blocks with at least one entry that passes search and
 * filters, each with only those entries, in the order `ordine`. A block sorts by its lowest
 * price among the entries shown.
 */
export function shownBlocks(lista, ordine, filtri = {}, conviene = (dati) => Boolean(dati?.occasione)) {
  const shown = blocks(lista.filter((v) => matches(v.data, filtri)));
  const key = cleanOrder(ordine);
  // `conviene`: when an entry shows «Conviene» (the app also checks that its prices still hold).
  const worthIt = (block) => Number(block.voci.some((v) => conviene(v.data)));
  return shown.sort(key === "conviene" ? (a, b) => worthIt(b) - worthIt(a) || byAdded(a, b) : COMPARE[key]);
}

/**
 * The entries in the order of the list with nothing filtered: the order of a round of
 * updates, fixed when it starts.
 */
export const roundOrder = (lista, ordine, conviene) => shownBlocks(lista, ordine, {}, conviene).flatMap((b) => b.voci);
