// Editions of a game: the lines of a row in the list and the menu of a sheet. Only pure functions.
import { tipiDellaVoce } from "./aks.js";
import { joinWords } from "./formato.js";
import { shortName } from "./piattaforme.js";
import { onlyType, sameTypes, typesLabel } from "./tipi.js";

/**
 * Lines «<edition>, <platforms>» for a row, one per (edition, types) pair in order of
 * appearance; the types are named unless they are only the keys («<edition>: <types>, <platforms>»).
 * `voci` come lowest price first. Returns null when there is a single pair.
 */
export function editionLines(voci) {
  const groups = new Map();
  for (const { data } of voci) {
    const types = tipiDellaVoce(data);
    const key = `${data.edizione.nome}\u0000${types.join()}`;
    if (!groups.has(key)) groups.set(key, { name: data.edizione.nome, types, platforms: [] });
    groups.get(key).platforms.push(shortName(data.piattaforma));
  }
  if (groups.size <= 1) return null;
  return [...groups.values()].map(({ name, types, platforms }) => {
    const head = onlyType(types, "chiavi") ? name : `${name}: ${typesLabel(types)}`;
    return `${head}, ${platforms.join(", ")}`;
  });
}

const distinct = (list) => [...new Set(list)];

/**
 * The edition menu of a sheet. `saved` are the entries in the list for this platform
 * (`{ edizione, tipi }`, maybe none), `shown` the edition on the sheet, `types` the types
 * pressed, `others` whether the game is in the list on other platforms too. Fields that do
 * not apply are null: `note` (what the list has), `put` (the single button «Aggiorna la
 * lista», which saves the edition shown and the types), `done` (announcement after it),
 * `remove` («Togli»). With one entry that already matches the edition and the types there
 * is only `remove`.
 */
export function listEdition({ saved, shown, types, platform, others }) {
  if (!saved.length) return { label: "Edizione", note: null, put: null, done: null, remove: null };
  const remove = others ? `Togli ${platform} dalla lista` : "Togli dalla lista";
  const same = saved.length === 1 && saved[0].edizione.id === shown.id;
  const label = same ? "Edizione in lista" : "Edizione";
  if (same && sameTypes(saved[0].tipi, types)) return { label, note: null, put: null, done: null, remove };
  // «Standard», or «Standard con chiavi e account» when the types are not the keys alone.
  const withTypes = (name, tipi) => (onlyType(tipi, "chiavi") ? name : `${name} con ${typesLabel(tipi)}`);
  const names = distinct(saved.map((v) => v.edizione.nome));
  const note = names.length >= 2
    ? `In lista per ${platform} hai le edizioni ${joinWords(names)}.`
    : `In lista per ${platform} hai ${withTypes(saved[0].edizione.nome, saved[0].tipi)}.`;
  const done = `In lista ora c'è ${withTypes(shown.nome, types)} per ${platform}.`;
  return { label, note, put: "Aggiorna la lista", done, remove };
}
