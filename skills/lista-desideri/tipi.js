// What an offer is: a key, a gift, an account, a disc or credit. Only pure functions.
//
// The site marks accounts (`account`) and discs (`activationPlatform: "physical-medium"`);
// gifts and credit are told only by the words of the region label (`GIFT`, `WALLET`).

import { joinWords } from "./formato.js";
import { words } from "./regioni.js";

/** The filters on a game sheet, also the tracked types of a list entry (`tipi`), in this order. */
export const FILTERS = [
  { id: "chiavi", label: "Chiavi", types: ["chiave", "gift"] },
  { id: "gift", label: "Gift", types: ["gift"] },
  { id: "account", label: "Account", types: ["account"] },
  { id: "dischi", label: "Dischi", types: ["disco"] },
  { id: "credito", label: "Credito", types: ["credito"] },
];
const ORDER = FILTERS.map((f) => f.id);

/** The type of an offer, by these rules in order: account, disc, credit, gift; anything else is a key. */
export function offerType(offerta) {
  const label = words(offerta.regione);
  if (offerta.account || label.includes("ACCOUNT")) return "account";
  if (offerta.fisico || label.includes("BOX")) return "disco";
  if (label.includes("WALLET")) return "credito";
  if (label.includes("GIFT")) return "gift";
  return "chiave";
}

/** Whether the offer is of one of the tracked types («chiavi» takes the gifts too). */
export function matchesTypes(offerta, tipi) {
  return FILTERS.some((f) => tipi.includes(f.id) && f.types.includes(offerta.tipo));
}

/** The filters that have at least one offer, in order. */
export function typesWithOffers(offerte) {
  return FILTERS.filter((f) => offerte.some((o) => f.types.includes(o.tipo ?? offerType(o)))).map((f) => f.id);
}

/** The filter a sheet opens with: the keys, or without keys the first type that has offers. */
export function defaultTypes(offerte) {
  const present = typesWithOffers(offerte);
  return [present.includes("chiavi") || !present.length ? "chiavi" : present[0]];
}

/**
 * Tracked types as they are kept: only known ones, once each, in order; «gift» is dropped
 * next to «chiavi», which already takes it. What is not a list of them counts as the keys.
 */
export function cleanTypes(value) {
  const known = ORDER.filter((id) => Array.isArray(value) && value.includes(id));
  const clean = known.includes("chiavi") ? known.filter((id) => id !== "gift") : known;
  return clean.length ? clean : ["chiavi"];
}

/** «chiavi», «chiavi e dischi», «chiavi, account e dischi»: what a list entry follows. */
export function typesLabel(tipi) {
  return joinWords(ORDER.filter((id) => tipi.includes(id)));
}

/** True if a list entry tracks only that type («chiavi», «dischi»). */
export const onlyType = (tipi, id) => tipi.length === 1 && tipi[0] === id;
/** True if two lists of tracked types hold the same types, in any order. */
export const sameTypes = (a, b) => a.every((id) => b.includes(id)) && b.every((id) => a.includes(id));
