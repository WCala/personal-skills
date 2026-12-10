// «Conviene»: quando il negozio ufficiale o un negozio preferito costa poco più del prezzo
// migliore, tanto vale comprare lì. Solo funzioni pure. Gli importi sono centesimi interi.

import { euro } from "./formato.js";

/** La soglia scelta dall'utente, in euro (5,99), come centesimi interi. Un valore illeggibile vale zero. */
export function sogliaInCentesimi(euroScelti) {
  const centesimi = Math.round(Number(euroScelti) * 100);
  return Number.isFinite(centesimi) && centesimi > 0 ? centesimi : 0;
}

/** Vero se ci sono entrambi i prezzi e l'altro (l'ufficiale, un preferito) costa al massimo `soglia` centesimi in più. */
export function conviene(migliore, altro, soglia) {
  // I prezzi arrivano anche dall'archivio: se non sono centesimi interi non si confrontano.
  if (!Number.isSafeInteger(migliore?.centesimi) || !Number.isSafeInteger(altro?.centesimi)) return false;
  return altro.centesimi <= migliore.centesimi + soglia;
}

const prezzo = (o) => (Number.isSafeInteger(o?.centesimi) && typeof o.negozio === "string" ? o : null);

/**
 * Chi conviene, o `null`. Se il prezzo migliore è già di un negozio preferito, lui. Altrimenti
 * il più economico tra l'ufficiale e il primo dei preferiti (`preferiti` è in ordine di
 * prezzo), se costa al massimo `soglia` centesimi in più del migliore; a parità, l'ufficiale.
 * `null` also when the best price is free (0 cents).
 */
function chiConviene(migliore, ufficiale, preferiti, soglia) {
  // A free best price has no deal.
  if (!Number.isSafeInteger(migliore?.centesimi) || migliore.centesimi <= 0) return null;
  const preferito = (Array.isArray(preferiti) ? preferiti : []).map(prezzo).find(Boolean) ?? null;
  const scelto = (chi, o) => ({ chi, negozio: o.negozio, centesimi: o.centesimi });
  if (preferito && conviene(migliore, preferito, 0)) return scelto("preferito", preferito);
  const conUfficiale = prezzo(ufficiale) && conviene(migliore, ufficiale, soglia);
  const conPreferito = preferito && conviene(migliore, preferito, soglia);
  if (conUfficiale && (!conPreferito || ufficiale.centesimi <= preferito.centesimi)) return scelto("ufficiale", ufficiale);
  return conPreferito ? scelto("preferito", preferito) : null;
}

/**
 * Ciò che il documento ricorda dell'occasione: `null`, oppure da quando conviene, chi
 * ("ufficiale" o "preferito"), quale negozio e a che prezzo. Finché negozio e prezzo non
 * cambiano l'occasione è la stessa (`precedente`): serve a non avvisare due volte della
 * stessa cosa.
 */
export function occasione(precedente, migliore, ufficiale, preferiti, soglia, adesso) {
  const ora = chiConviene(migliore, ufficiale, preferiti, soglia);
  if (!ora) return null;
  const stessa = typeof precedente?.dal === "string" && ["chi", "negozio", "centesimi"].every((campo) => precedente[campo] === ora[campo]);
  return { dal: stessa ? precedente.dal : adesso.toISOString(), ...ora };
}

/** «Steam 34,99 €, solo 4,11 € in più». */
export const testoConviene = (migliore, ufficiale) => ufficiale.negozio + restoConviene(migliore, ufficiale);

/** testoConviene after the store's name. */
function restoConviene(migliore, ufficiale) {
  const differenza = ufficiale.centesimi - migliore.centesimi;
  const quanto = differenza > 0 ? `solo ${euro(differenza)} in più` : differenza < 0 ? `${euro(-differenza)} in meno` : "allo stesso prezzo";
  return ` ${euro(ufficiale.centesimi)}, ${quanto}`;
}

/**
 * L'etichetta di un'occasione e il testo che la spiega, dai campi di una voce (`occasione`,
 * `migliore`, `ufficiale`), o `null`:
 * «Conviene l'ufficiale» + «Steam 34,99 €, solo 4,11 € in più di GAMESEAL» (o «allo stesso prezzo di …»,
 * o «Steam 30,88 €, il prezzo più basso» quando il prezzo migliore è il suo);
 * «Conviene» + «K4G, 3,00 € meno di Steam», «K4G, stesso prezzo di Steam»,
 * «K4G» senza un ufficiale, «K4G, solo 2,50 € in più di GAMESEAL» se non è il prezzo migliore.
 * Without `migliore.negozio` the sentence ends before « di …».
 * The sentence starts with the shop's name: `negozio` and `resto` are its two parts (the list
 * puts the seal between them).
 */
export function testoOccasione({ occasione: scelta, migliore, ufficiale }) {
  // A document written by 1.2.2 can have a deal on a price of 0: no text for it.
  if (!prezzo(scelta) || !Number.isSafeInteger(migliore?.centesimi) || migliore.centesimi <= 0) return null;
  const parti = (etichetta, resto) => ({ etichetta, testo: scelta.negozio + resto, negozio: scelta.negozio, resto });
  // The store the price is compared with, when known and not the same store.
  const di = typeof migliore.negozio === "string" && migliore.negozio && migliore.negozio !== scelta.negozio ? ` di ${migliore.negozio}` : "";
  const inPiu = scelta.centesimi - migliore.centesimi;
  if (scelta.chi === "ufficiale") {
    // The official store is itself the best price: it is not named twice.
    if (inPiu === 0 && migliore.negozio === scelta.negozio) return parti("Conviene l'ufficiale", ` ${euro(scelta.centesimi)}, il prezzo più basso`);
    return parti("Conviene l'ufficiale", restoConviene(migliore, scelta) + (inPiu >= 0 ? di : ""));
  }
  if (scelta.chi !== "preferito") return null;
  let resto = "";
  if (inPiu > 0) resto = `, solo ${euro(inPiu)} in più${di}`;
  else if (prezzo(ufficiale) && ufficiale.centesimi === scelta.centesimi) resto = `, stesso prezzo di ${ufficiale.negozio}`;
  else if (prezzo(ufficiale) && ufficiale.centesimi > scelta.centesimi) resto = `, ${euro(ufficiale.centesimi - scelta.centesimi)} meno di ${ufficiale.negozio}`;
  return parti("Conviene", resto);
}
