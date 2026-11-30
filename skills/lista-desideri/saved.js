// What a game sheet shows straight away from the saved wishlist document, while the fresh
// page is on its way from Allkeyshop. No request and no cache: only the document's fields,
// with the same rules as the list row.

import { daRileggere, evitato, immagineFidata } from "./aks.js";

/**
 * The label of an entry whose prices no longer hold for whoever buys now (another country,
 * other avoided sites): `null` when they still hold.
 */
export function staleLabel(dati, contesto) {
  if (!daRileggere(dati, contesto)) return null;
  return dati.migliore && evitato(dati.migliore, contesto.evitati)
    ? `Eviti ${dati.migliore.negozio}: prezzo da riaggiornare`
    : "Prezzi da riaggiornare";
}

/**
 * The saved sheet of a wishlist document. `best` and `official` are the document's
 * `migliore` and `ufficiale`; `activation` is the saved activation state, only while the
 * prices still hold (otherwise `stale` says why they do not).
 */
export function savedSheet(dati, contesto) {
  const stale = staleLabel(dati, contesto);
  const best = dati.migliore ?? null;
  return {
    title: dati.titolo,
    image: immagineFidata(dati.immagine),
    edition: dati.edizione?.nome ?? "",
    best,
    official: dati.ufficiale ?? null,
    activation: !stale && best ? best.attivabile : null,
    stale,
    readAt: dati.aggiornato,
  };
}
