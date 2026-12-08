// Editions of a game: the lines of a row in the list and the menu of a sheet. Only pure functions.
import { tipiDellaVoce } from "./aks.js";
import { joinWords } from "./formato.js";
import { shortName } from "./piattaforme.js";
import { onlyType, sameTypes, typesLabel } from "./tipi.js";

/**
 * Lines «<edition>: <platforms>» for a row, one per (edition, types) pair in order of
 * appearance; the types are named unless they are only the keys («<edition>, <types>: …»).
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
    const head = onlyType(types, "chiavi") ? name : `${name}, ${typesLabel(types)}`;
    return `${head}: ${platforms.join(", ")}`;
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
  const single = saved.length === 1;
  const label = single && saved[0].edizione.id === shown.id ? "Edizione in lista" : "Edizione";
  if (single && label === "Edizione in lista" && sameTypes(saved[0].tipi, types)) {
    return { label, note: null, put: null, done: null, remove };
  }
  const names = distinct(saved.map((v) => v.edizione.nome));
  const first = saved[0];
  let note;
  if (names.length >= 2) note = `In lista per ${platform} hai le edizioni ${joinWords(names)}.`;
  else if (onlyType(first.tipi, "chiavi")) note = `In lista per ${platform} hai ${first.edizione.nome}.`;
  else note = `In lista per ${platform} hai ${first.edizione.nome} con ${typesLabel(first.tipi)}.`;
  const done = onlyType(types, "chiavi")
    ? `In lista ora c'è ${shown.nome} per ${platform}.`
    : `In lista ora c'è ${shown.nome} con ${typesLabel(types)} per ${platform}.`;
  return { label, note, put: "Aggiorna la lista", done, remove };
}
