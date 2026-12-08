// Editions of a game: the lines of a row in the list and the menu of a sheet. Only pure functions.
import { shortName } from "./piattaforme.js";

/**
 * Lines «<edition>: <platforms>» for a row, one per edition in order of appearance.
 * `voci` come lowest price first. Returns null when there is a single edition.
 */
export function editionLines(voci) {
  const byEdition = new Map();
  for (const { data } of voci) {
    const name = data.edizione.nome;
    if (!byEdition.has(name)) byEdition.set(name, []);
    byEdition.get(name).push(shortName(data.piattaforma));
  }
  if (byEdition.size <= 1) return null;
  return [...byEdition].map(([name, platforms]) => `${name}: ${platforms.join(", ")}`);
}

/**
 * The edition menu of a sheet: its label and, when the edition shown is not the one in
 * the list, the texts for swapping it. `saved` is null if the platform is not in the list.
 */
export function listEdition({ saved, shown, platform }) {
  if (!saved) return { label: "Edizione", swap: null };
  if (saved.id === shown.id) return { label: "Edizione in lista", swap: null };
  return {
    label: "Edizione",
    swap: {
      note: `In lista per ${platform} hai l'edizione ${saved.nome}.`,
      put: `Metti ${shown.nome} in lista al posto di ${saved.nome}`,
      remove: `Togli ${platform} dalla lista`,
      done: `In lista ora c'è l'edizione ${shown.nome} per ${platform}.`,
    },
  };
}
