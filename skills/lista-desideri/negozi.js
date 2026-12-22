// The shops: which ones are the platform's official stores for who buys, which key shops the
// user prefers or avoids, and the list the app shows in the «Negozi» setting. Only pure
// functions, no DOM and no SDK.
//
// Who buys (`contesto`): `{ paese, soglia, segni }`. `segni` is the value of the «Negozi»
// setting: element id → "yes" or "no". For an official PC store a tick means «only the ticked
// ones count» and a cross «ignored»; for a key shop a tick is «preferred» and a cross
// «avoided». What is asked of a page (`scelta`): `{ edizione, tipi, piattaforma }`.

import { statoOfferta } from "./regioni.js";
import { onlyType } from "./tipi.js";

/** The groups of the «Negozi» setting, as the manifest declares them. */
export const GROUPS = ["playstation", "xbox", "nintendo", "pc", "chiavi"];
/** The most elements the app takes in one setting. */
export const MAX_OPTIONS = 500;
/** The most shops the archive keeps: the names come from pages of a site, and must not grow without end. */
export const MAX_SHOPS = 1000;
/** True for the id of a shop as the archive keeps it: the site's number, as text. */
export const isShopId = (id) => typeof id === "string" && /^[0-9]{1,16}$/.test(id);

const FAMILIES = {
  pc: "pc", "playstation-4": "playstation", "playstation-5": "playstation", "xbox-one": "xbox", "xbox-series-x": "xbox",
  switch: "nintendo", "switch-2": "nintendo",
};
/** The family of a page from the site's platform id: "pc", "playstation", "xbox", "nintendo", or `null`. */
export const family = (piattaforma) => (Object.hasOwn(FAMILIES, piattaforma) ? FAMILIES[piattaforma] : null);

/**
 * The official stores, in the order of the setting. `site(c)`: the names the site gives
 * the store of who buys (`c`: the country as the site writes it). Console stores are fixed,
 * and shown with the name of the site.
 */
const OFFICIALS = [
  { id: "ps-store", group: "playstation", site: (c) => [`PS Store ${c}`] },
  { id: "xbox-console", group: "xbox", site: (c) => [`Xbox ${c}`] },
  { id: "nintendo-eshop", group: "nintendo", site: (c) => [`Nintendo eShop ${c}`] },
  { id: "nintendo-store", group: "nintendo", site: (c) => [`My Nintendo Store ${c}`] },
  { id: "steam", group: "pc", label: "Steam", site: () => ["Steam"] },
  { id: "gog", group: "pc", label: "GOG", site: () => ["Gog.com"] },
  { id: "epic", group: "pc", label: "Epic Games Store", site: () => ["Epic Games"] },
  // The site has no «Xbox» without a country: on PC pages too it is the store of the country.
  { id: "xbox-pc", group: "pc", label: "Xbox", site: (c) => [`Xbox ${c}`] },
];
/** The only shop seen selling discs: the official one for an entry that tracks only discs. */
const DISC_SHOP = 690;

/** A shop name as it is compared: the same shop however the site spaces or capitalizes it. */
export const plain = (name) => String(name ?? "").normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

/**
 * True if a shop the site marks as the platform's own (`isFirstParty`) is one of the official
 * stores above, for any country: only those are official for the skill. The others the site
 * marks so (EA app, Battle.net and Ubisoft Store sell only their publisher's games; decided
 * on 04/12/2026) are read as key shops.
 */
export function isOfficialName(nome) {
  const name = plain(nome);
  const country = / ([a-z]{2})$/.exec(name)?.[1]?.toUpperCase() ?? "";
  return OFFICIALS.some((o) => o.site(country).map(plain).includes(name));
}

/**
 * The key shops in the «Negozi» list from the first opening, even right after a reset (decided
 * on 04/12/2026): the stores of a publisher, with the site's ids and names. Shaped as a page,
 * they are kept like the shops of a page read (`newShops`), and only if missing.
 */
export const STARTING_SHOPS = {
  offerte: [[342, "EA.com"], [444, "Battle.net"], [50, "Ubisoft Store EU"], [505, "Ubisoft Store DE"], [506, "Ubisoft Store ES"], [503, "Ubisoft Store FR"], [502, "Ubisoft Store NL"]]
    .map(([idNegozio, negozio]) => ({ idNegozio, negozio, ufficiale: false })),
};
const siteCountry = (paese) => (paese === "GB" ? "UK" : paese);
const mark = (contesto, id) => {
  const value = contesto.segni && typeof contesto.segni === "object" && Object.hasOwn(contesto.segni, id) ? contesto.segni[id] : null;
  return value === "yes" || value === "no" ? value : null;
};

/**
 * The element of «Negozi» an offer belongs to as an official store, or `null`: by name and
 * by the site's own mark (`isFirstParty`), on a page of its family, for the buyer's country.
 * A key shop called «Steam» is not Steam.
 */
export function officialId(offerta, piattaforma, paese) {
  if (!offerta.ufficiale) return null;
  const group = family(piattaforma);
  const name = plain(offerta.negozio);
  const names = (o) => o.site(siteCountry(paese)).map(plain);
  return OFFICIALS.find((o) => o.group === group && names(o).includes(name))?.id ?? null;
}

/** True for an official PC store the user crossed out: out of the best price too. */
export function ignored(offerta, scelta, contesto) {
  const id = officialId(offerta, scelta.piattaforma, contesto.paese);
  return id !== null && family(scelta.piattaforma) === "pc" && mark(contesto, id) === "no";
}

const shopMark = (offerta, contesto) => (offerta.ufficiale ? null : mark(contesto, String(offerta.idNegozio)));
/** True for a key shop the user avoids. */
export const avoided = (offerta, contesto) => shopMark(offerta, contesto) === "no";
/** True for a key shop the user prefers. */
export const preferred = (offerta, contesto) => shopMark(offerta, contesto) === "yes";

/**
 * True if the offer can be the best price: not of an avoided shop, not of an ignored PC
 * store, not of a region that does not activate in the country. An unclear region stays in.
 */
export function usable(offerta, scelta, contesto) {
  return !avoided(offerta, contesto) && !ignored(offerta, scelta, contesto) && statoOfferta(offerta, contesto.paese) !== "no";
}

/**
 * True if the offer is of an official store that counts for the comparison. Console: the
 * store of the buyer's country. PC: with at least one tick only the ticked stores, with none
 * all those without a cross. An entry that tracks only discs: the disc shop.
 */
export function counts(offerta, scelta, contesto) {
  if (onlyType(scelta.tipi, "dischi")) return offerta.idNegozio === DISC_SHOP && offerta.tipo === "disco";
  const id = officialId(offerta, scelta.piattaforma, contesto.paese);
  if (id === null) return false;
  if (family(scelta.piattaforma) !== "pc") return true;
  const pc = OFFICIALS.filter((o) => o.group === "pc").map((o) => o.id);
  return pc.some((other) => mark(contesto, other) === "yes") ? mark(contesto, id) === "yes" : mark(contesto, id) !== "no";
}

// ---- The list for the app -------------------------------------------------------

/**
 * True if the app would take the text as the label of an element: 1–80 characters, a letter
 * or a digit in it, only letters, digits, signs and single plain spaces (none at the ends),
 * at most 4 signs in a row. Stricter than the app, never looser: one refused label refuses
 * the whole list.
 */
export function isLabel(text) {
  if (typeof text !== "string" || !/^[\p{L}\p{N}\p{P}\p{S} ]+$/u.test(text) || [...text].length > 80) return false;
  // Letters and signs that show nothing (Hangul fillers, blank Braille): the app refuses them.
  if (/[\u115F\u1160\u2800\u3164\uFFA0]/u.test(text)) return false;
  return /[\p{L}\p{N}]/u.test(text) && text.trim() === text && !text.includes("  ") && !/[\p{P}\p{S}]{5}/u.test(text);
}

/**
 * The shops of a page not yet in the archive (`known`: their ids): `{ id, nome }`, the id of
 * the site as text. Never the platform's own stores, never a name the app would refuse, and
 * no more than `MAX_SHOPS` in all.
 */
export function newShops(prodotto, known) {
  const found = new Map();
  for (const o of prodotto.offerte) {
    const id = String(o.idNegozio);
    if (known.size + found.size >= MAX_SHOPS) break;
    if (!o.ufficiale && isShopId(id) && !known.has(id) && !found.has(id) && isLabel(o.negozio)) found.set(id, { id, nome: o.negozio });
  }
  return [...found.values()];
}

/**
 * The elements of «Negozi» for `personal.settings.setOptions`: the official stores, then the
 * key shops of the archive (`shops`: `{ id, nome }`) in alphabetical order, as many as fit
 * in the app's limit. Two shops with the same name: the second carries its id.
 */
export function shopOptions(paese, shops, segni = {}) {
  const c = siteCountry(paese);
  const officials = OFFICIALS.map((o) =>
    o.label ? { id: o.id, label: o.label, group: o.group } : { id: o.id, label: o.site(c)[0], group: o.group, readOnly: true });
  const sorted = [...shops].sort((a, b) => a.nome.localeCompare(b.nome, "it", { sensitivity: "base" }) || a.nome.localeCompare(b.nome, "it") || Number(a.id) - Number(b.id));
  const labels = new Set();
  const keys = [];
  // Over the limit the marked shops stay first: a cut shop would lose its mark in silence.
  const marked = (shop) => Object.hasOwn(segni, shop.id);
  const kept = new Set([...sorted.filter(marked), ...sorted.filter((s) => !marked(s))].slice(0, MAX_OPTIONS - officials.length));
  for (const shop of sorted.filter((s) => kept.has(s))) {
    const label = labels.has(shop.nome) ? `${shop.nome} (${shop.id})` : shop.nome;
    labels.add(label);
    keys.push({ id: shop.id, label, group: "chiavi" });
  }
  return [...officials, ...keys];
}

// ---- What a list entry remembers ---------------------------------------------------

/** The id of an element of the setting, as the app wants it. */
const MARK_ID = /^[a-z0-9-]{1,64}$/;

/**
 * The marks an entry was computed with, as a text: those of the key shops and, for a PC
 * page, of the PC stores. For who reads the document it is an opaque text.
 */
export function marksKey(segni, piattaforma) {
  const pc = family(piattaforma) === "pc";
  const official = new Set(OFFICIALS.map((o) => o.id));
  return Object.keys(segni && typeof segni === "object" ? segni : {})
    // Only ids `readKey` reads back: a text it cannot read would make every entry stale for good.
    .filter((id) => MARK_ID.test(id) && mark({ segni }, id) && (pc || !official.has(id)))
    .sort()
    .map((id) => `${id}:${segni[id]}`)
    .join(",");
}

/** The marks of a `marksKey` text, element id → "yes" or "no"; `null` if it is not one. */
export function readKey(text) {
  if (typeof text !== "string") return null;
  const marks = new Map();
  for (const part of text ? text.split(",") : []) {
    const [id, value, ...more] = part.split(":");
    if (more.length || !MARK_ID.test(id) || (value !== "yes" && value !== "no")) return null;
    marks.set(id, value);
  }
  return marks;
}

/** True for the id of an official store of the setting (not of a key shop). */
export const isOfficialId = (id) => OFFICIALS.some((o) => o.id === id);
