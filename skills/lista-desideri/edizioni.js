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
 * not apply are null: `note` (what the list has), `put` (button that saves the edition shown
 * and the types), `done` (announcement after it), `remove` («Togli»).
 */
export function listEdition({ saved, shown, types, platform, others }) {
  if (!saved.length) return { label: "Edizione", note: null, put: null, done: null, remove: null };
  const remove = others ? `Togli ${platform} dalla lista` : "Togli dalla lista";
  if (saved.length === 1 && saved[0].edizione.id === shown.id) {
    const put = sameTypes(saved[0].tipi, types) ? null : `Segui ${typesLabel(types)}`;
    return { label: "Edizione in lista", note: null, put, done: null, remove };
  }
  const names = distinct(saved.map((v) => v.edizione.nome));
  const note = names.length === 1 ? `In lista per ${platform} hai l'edizione ${names[0]}.` : `In lista per ${platform} hai le edizioni ${joinWords(names)}.`;
  const replaced = distinct(saved.filter((v) => v.edizione.id !== shown.id).map((v) => v.edizione.nome));
  const current = saved.find((v) => v.edizione.id === shown.id);
  const typesDiffer = current ? !sameTypes(current.tipi, types) : saved.some((v) => !sameTypes(v.tipi, types));
  const withTypes = typesDiffer ? ` con ${typesLabel(types)}` : "";
  return {
    label: "Edizione",
    note,
    put: `Metti ${shown.nome}${withTypes} in lista al posto di ${joinWords(replaced)}`,
    done: `In lista ora c'è l'edizione ${shown.nome}${withTypes} per ${platform}.`,
    remove,
  };
}
