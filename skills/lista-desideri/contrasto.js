// Il testo sul fondo pieno dei gettoni «Altre piattaforme»: il fondo è il colore d'accento
// esatto, il testo è quello tra `--gp-accent-ink` e l'inchiostro della skill che contrasta di
// più (rapporto WCAG 2.x). Solo funzioni pure, senza DOM (SPEC 1.2.2, decisione 1).

const COLORE = /^#[0-9a-f]{6}$/i;

/** La luminanza relativa WCAG 2.x di un colore `#rrggbb` già controllato. */
function luminanza(colore) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(colore.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Il rapporto di contrasto WCAG 2.x tra due colori `#rrggbb` (da 1 a 21), o `null` se uno dei due non è in quella forma. */
export function contrasto(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return null;
  if (!COLORE.test(a) || !COLORE.test(b)) return null;
  const [la, lb] = [luminanza(a), luminanza(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Tra i colori `testi`, quello che contrasta di più con `fondo`; a parità il primo. `null` se `fondo` non è valido; i testi non validi si saltano (`null` se nessuno è valido). */
export function testoSu(fondo, testi) {
  let scelto = null;
  let migliore = 0;
  for (const testo of testi) {
    const rapporto = contrasto(fondo, testo);
    if (rapporto !== null && rapporto > migliore) {
      scelto = testo;
      migliore = rapporto;
    }
  }
  return scelto;
}
