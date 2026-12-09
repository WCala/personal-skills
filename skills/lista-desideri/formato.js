// Come la skill scrive gli importi: un solo modo, per la lista, la scheda e gli avvisi.

/** Centesimi interi → «30,88 €», con lo spazio che non va a capo prima del simbolo. */
/** «a», «a e b», «a, b e c»: names in a sentence; `parola` joins the last two («e», «o»). */
export const joinWords = (nomi, parola = "e") => (nomi.length < 2 ? nomi.join("") : `${nomi.slice(0, -1).join(", ")} ${parola} ${nomi.at(-1)}`);

export const euro = (centesimi) => (centesimi / 100).toLocaleString("it-IT", { style: "currency", currency: "EUR" });

/** The text of an amount: «Gratis» for a free offer (0 cents), the price otherwise. */
export const prezzoTesto = (centesimi) => (centesimi === 0 ? "Gratis" : euro(centesimi));
