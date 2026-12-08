// Dove si attiva una chiave: l'etichetta di regione di Allkeyshop letta per parti, e ciò che se
// ne ricava per il paese dell'utente. Solo funzioni pure, senza DOM né SDK.
//
// The region labels are the names the site shows next to every offer (`filter_name`). The
// site explains each with a sentence but never lists the countries: which countries are
// «Europe» is decided here. The rules cover only the words of the 64 labels seen on the site
// (docs/lista-desideri-analisi.md in the work repository); a label with any other word is
// never taken as usable: «regione non chiara». «GLOBAL» holds for every country on the PC
// and console stores (`GLOBAL_HOLDS`); a disc is bought, not activated (`amazonCountry`).

import { joinWords } from "./formato.js";

/** I 27 paesi dell'Unione europea. */
const UE = "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" ");
// «EU», «EUROPE» and «EMEA» surely activate only in the 27 countries of the Union (Cala, 08/12/2026,
// replacing the decision of 04/12/2026 that counted the United Kingdom too). The other European
// countries, the United Kingdom included, stay unknown.
const EUROPE_SURE = UE;
/** Gli altri paesi europei: per loro «Europa» resta da verificare. */
const EUROPA_ALTRI = "AD AL BA BY CH FO GB GG GI IM IS JE LI MC MD ME MK NO RS SM TR UA VA XK".split(" ");

// `si`: the countries where it surely activates. `incerti`: those for which nobody knows
// («resto» = every other country). A country in neither: it does not activate.
const TUTTI = { si: "tutti" };
const EUROPA = { si: EUROPE_SURE, incerti: EUROPA_ALTRI };
// «Europe, Middle East and Africa and several other countries»: outside the Union, unknown.
const EMEA = { si: EUROPE_SURE, incerti: "resto" };
// «Rest Of the World. Can not be activated in several countries»: the site never says which.
const ROW = { si: [], incerti: "resto" };
const solo = (paese) => ({ si: [paese] });

/** The region words seen in the labels, as whole words. */
const AREAS = new Map(Object.entries({
  GLOBAL: TUTTI, EUROPE: EUROPA, EU: EUROPA, EMEA, ROW, UK: solo("GB"), USA: solo("US"), US: solo("US"), AUSTRIA: solo("AT"), FRANCE: solo("FR"),
}));
/** Words of the labels that say the store, the product or nothing: they are not regions. */
const NOISE = new Set("STEAM EA EPIC GOG WINDOWS XBOX XS PC UBISOFT BATTLENET PLAYSTATION PSN PS5 SERIES CODE GIFT ACCOUNT BOX WALLET ONLY IN LANGUAGE".split(" "));
const NEGATIONS = new Set(["EXCEPT", "EXCLUDING", "NOT", "NON", "WITHOUT"]);
/** The language words seen in the labels. FR, DE, POL and RUS only inside a list with slashes. */
const LANGUAGES = { ENGLISH: "inglese", ENG: "inglese", EN: "inglese", FR: "francese", DE: "tedesco", POL: "polacco", RUS: "russo" };
const ENGLISH = ["ENGLISH", "ENG", "EN"];
/**
 * Where a key activates (`activationPlatform`) so that «GLOBAL» holds for every country: the PC
 * stores and the console stores. With any other value (`physical-medium` goes to the discs) it
 * is not clear.
 */
const GLOBAL_HOLDS = new Set(["steam", "gog", "epic-store", "ea-app", "battle-net", "ubisoft-connect", "microsoft-windows", "xbox", "playstation-store", "nintendo-eshop", "xbox-play-anywhere"]);

const upper = (text) => String(text ?? "").normalize("NFKC").toUpperCase();
/** The words of a label or of a sentence: letters and digits, `X|S` as one word. */
export const words = (text) => upper(text).replaceAll("X|S", "XS").split(/[^A-Z0-9]+/).filter(Boolean);

/**
 * The languages written in a label, and the label without them: a list with slashes made
 * only of language words, with English among them (`ENG/POL/RUS`, `EN/FR/DE`), or English
 * alone (`ENG`, `EN`, `ENGLISH`).
 */
function languages(label) {
  let rest = upper(label);
  const found = [];
  for (const group of rest.match(/[A-Z]+(?:\/[A-Z]+)+/g) ?? []) {
    const parts = group.split("/");
    if (!parts.every((p) => Object.hasOwn(LANGUAGES, p)) || !parts.some((p) => ENGLISH.includes(p))) continue;
    found.push(...parts.map((p) => LANGUAGES[p]));
    rest = rest.replace(group, " ");
  }
  if (!found.length && words(rest).some((w) => ENGLISH.includes(w))) found.push("inglese");
  return { found: [...new Set(found)], rest };
}

/**
 * The languages of an offer written out, or `null`: «solo inglese», «solo inglese, polacco o
 * russo», «inglese, francese o tedesco» (without «solo» when the label has no `ONLY`). They
 * never take a key out of the best price: they are shown next to it.
 */
export function linguaOfferta(offerta) {
  const { found } = languages(offerta.regione);
  if (!found.length) return null;
  const list = joinWords(found, "o");
  return words(offerta.regione).includes("ONLY") ? `solo ${list}` : list;
}

/**
 * The regions named by a text, read word by word. `strict` (a label): any word that is
 * neither a region, nor a language, nor a known word without a place makes it unclear. A
 * sentence of the site is read for its region words only. `null`: unclear.
 */
function areas(text, strict) {
  const found = new Set();
  for (const word of words(text)) {
    if (NEGATIONS.has(word)) return null;
    if (AREAS.has(word)) found.add(AREAS.get(word));
    else if (strict && !NOISE.has(word) && !ENGLISH.includes(word)) return null;
  }
  return [...found];
}

/** Whether a region holds for the country: "si", "no" or "da-verificare". */
function inArea(area, paese, globalHolds) {
  if (area.si === "tutti") return globalHolds ? "si" : "da-verificare";
  if (area.si.includes(paese)) return "si";
  return area.incerti === "resto" || area.incerti?.includes(paese) ? "da-verificare" : "no";
}

const nomi = typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames(["it"], { type: "region" }) : null;

/** Il nome del paese in italiano; un codice che non esiste resta com'è. */
export function nomePaese(codice) {
  try {
    return nomi?.of(codice) ?? codice;
  } catch {
    return codice;
  }
}

/** The two capitals at the end of a shop's name («PS Store IT» → IT), or undefined. */
const lastWord = (nome) => /\S ([A-Z]{2})$/.exec(String(nome ?? "").trim().replace(/\s+/g, " "))?.[1];

/**
 * Il paese di un negozio della piattaforma che lo porta in fondo al nome («PS Store IT»),
 * o `null`. Vale solo per i negozi della piattaforma: un rivenditore con un paese nel nome
 * («Gamesplanet UK») vende chiavi la cui regione è scritta nell'offerta.
 */
export function paeseDelNegozio(nome) {
  // Spazi in più non devono nascondere la sigla: «PS Store  ES» è sempre il negozio spagnolo.
  const sigla = lastWord(nome);
  if (!sigla || sigla === "EU") return null;
  const paese = sigla === "UK" ? "GB" : sigla;
  // Due maiuscole che non sono un paese («Xbox PC») non lo diventano.
  return nomePaese(paese) === paese ? null : paese;
}

/**
 * The countries where a store sells, when the site marks it as the platform's or the
 * publisher's own (`firstParty`, or `ufficiale`) and its name ends with a country: that
 * country, or for a key shop the 27 of the Union with «EU» («Ubisoft Store EU»; an official
 * store with «EU» is read by its label, as before). `null` for any other offer. The store
 * says where one can buy; the label, where the key activates (Cala, 04/12/2026).
 */
export function soldIn(offerta) {
  if (!offerta.ufficiale && !offerta.firstParty) return null;
  if (!offerta.ufficiale && lastWord(offerta.negozio) === "EU") return UE;
  const paese = paeseDelNegozio(offerta.negozio);
  return paese ? [paese] : null;
}

/** A disc: the site marks it as physical, or the skill reads it so from the type. */
export const isDisc = (offerta) => offerta.fisico === true || offerta.tipo === "disco";

/** The country of an Amazon store (`Amazon.it` → "IT"), or `null`: the whole name must be that. */
export function amazonCountry(nome) {
  const code = /^amazon\.([a-z]{2})$/i.exec(String(nome ?? "").trim())?.[1]?.toUpperCase();
  return code && nomePaese(code) !== code ? code : null;
}

/** A negation inside brackets: the explanation contradicts the region before it. */
const negatedInBrackets = (label) => (label.match(/\([^)]*\)/g) ?? []).some((part) => words(part).some((w) => NEGATIONS.has(w)));

/**
 * Se un'offerta si attiva nel paese: "si", "no" o "da-verificare" (regione non chiara).
 * - A store tied to a country (`soldIn`) sells only there: "no" anywhere else. The official
 *   one decides by itself: on PS Store ES only who has the Spanish account buys, whatever
 *   region the site writes. A key shop the site marks so (Ubisoft Store DE) is then read by
 *   its label, like the others.
 * - A disc is "si" only for the country of its Amazon (`Amazon.it` → IT), otherwise
 *   "da-verificare", never "no" (its label says the edition, not where it works): "no" comes
 *   only from the rule above, for a store tied to another country.
 * - «GLOBAL» holds for every country on the PC and console stores (`GLOBAL_HOLDS`), also
 *   when it comes from the site's sentence; with any other activation it is not clear.
 * - Otherwise the label, read by parts; the text in brackets explains the region before it
 *   and does not count, but a negation in it makes the label not clear (Cala, 04/12/2026).
 *   With no region in the label, the site's sentence is read, for the same region words. More than one region: "si" if all of them hold, "no" if all of them are
 *   known and none holds («USA/UK» for Italy), otherwise not clear (Cala, 04/12/2026).
 */
export function statoOfferta(offerta, paese) {
  const sold = soldIn(offerta);
  if (sold && !sold.includes(paese)) return "no";
  if (sold && offerta.ufficiale) return "si";
  if (isDisc(offerta)) return amazonCountry(offerta.negozio) === paese ? "si" : "da-verificare";
  const rest = languages(offerta.regione).rest;
  if (negatedInBrackets(rest)) return "da-verificare";
  const label = rest.replace(/\([^)]*\)/g, " ");
  let found = areas(label, true);
  if (found && !found.length) found = areas(offerta.frase, false);
  if (!found?.length) return "da-verificare";
  const states = found.map((area) => inArea(area, paese, GLOBAL_HOLDS.has(offerta.attivazione)));
  if (states.length === 1) return states[0];
  if (states.every((s) => s === "si")) return "si";
  return states.every((s) => s === "no") ? "no" : "da-verificare";
}

// ---- Il paese nelle frasi ------------------------------------------------------

// «in Italia», ma non «in Stati Uniti»: i paesi che vogliono un'altra preposizione.
const PREPOSIZIONE = { US: "negli", GB: "nel", NL: "nei", AE: "negli", PH: "nelle", MV: "alle", BS: "alle", SC: "alle" };

/** «in Italia», «negli Stati Uniti»: il paese come complemento di luogo. */
export function nelPaese(codice) {
  const nome = nomePaese(codice);
  if (Object.hasOwn(PREPOSIZIONE, codice)) return `${PREPOSIZIONE[codice]} ${nome}`;
  if (nome.startsWith("Isole ")) return `nelle ${nome}`;
  if (nome.startsWith("Isola ")) return `nell'${nome}`;
  return `in ${nome}`;
}

export const STATI = ["si", "no", "da-verificare"];

/**
 * L'etichetta accanto a un prezzo. `offerta` dà regione e negozio per il caso «non chiara».
 * Uno stato che non è tra i tre (un documento scritto male) vale come «da verificare». Un disco
 * si compra, non si attiva: «si» o «da verificare», anche per un «no» salvato.
 */
export function etichettaStato(stato, offerta, paese) {
  if (isDisc(offerta)) {
    if (stato === "si") return `Si compra ${nelPaese(paese)}`;
    return offerta.regione ? `Da verificare dove si compra: «${offerta.regione}» su ${offerta.negozio}` : `Da verificare dove si compra su ${offerta.negozio}`;
  }
  if (stato === "si") return `Si attiva ${nelPaese(paese)}`;
  if (stato === "no") return `Non si attiva ${nelPaese(paese)}`;
  return offerta.regione ? `Regione non chiara: «${offerta.regione}» su ${offerta.negozio}` : `Regione non indicata su ${offerta.negozio}`;
}
