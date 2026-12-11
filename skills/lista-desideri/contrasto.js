// The text on the solid background of the «Altre piattaforme» chips: the background is the
// exact accent colour, the text is whichever of `--gp-accent-ink` and the skill's ink
// contrasts more (WCAG 2.x ratio). Pure functions only, no DOM (SPEC 1.2.2, decision 1).

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** The WCAG 2.x relative luminance of an already checked `#rrggbb` colour. */
function luminance(color) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG 2.x contrast ratio between two `#rrggbb` colours (1 to 21), or `null` if either is not in that form. */
export function contrastRatio(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return null;
  if (!HEX_COLOR.test(a) || !HEX_COLOR.test(b)) return null;
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Among the colours `texts`, the one that contrasts most with `background`; the first on a tie. `null` if `background` is not valid; invalid texts are skipped (`null` if none is valid). */
export function textOn(background, texts) {
  let chosen = null;
  let best = 0;
  for (const text of texts) {
    const ratio = contrastRatio(background, text);
    if (ratio !== null && ratio > best) {
      chosen = text;
      best = ratio;
    }
  }
  return chosen;
}

/** Mixes two `#rrggbb` colours channel by channel in sRGB, like `color-mix(in srgb, a share%, b)`; `share` (0 to 1) is the part of `a`. Returns a lowercase `#rrggbb`, or `null` if either colour is not in that form. */
export function mixColors(a, b, share) {
  if (typeof a !== "string" || typeof b !== "string") return null;
  if (!HEX_COLOR.test(a) || !HEX_COLOR.test(b)) return null;
  return (
    "#" +
    [1, 3, 5]
      .map((i) => {
        const ca = parseInt(a.slice(i, i + 2), 16);
        const cb = parseInt(b.slice(i, i + 2), 16);
        return Math.round(ca * share + cb * (1 - share)).toString(16).padStart(2, "0");
      })
      .join("")
  );
}
