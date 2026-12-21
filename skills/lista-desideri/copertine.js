// Covers of the saved games. The skill never shows an image from the site: it asks the app for
// the cover (personal.net.image, in its own queue as an automatic request), redraws it small
// on a canvas and saves only the result in the `covers` collection, one document per product:
// `{ dataUrl, larghezza, altezza }`. A document that arrives from synchronization or a backup
// is checked before it is shown. No DOM here: loading and drawing come from outside, so this
// runs in Node too.

/** The longest side of a saved cover, in pixels (320 high for a cover), and the most a document may weigh. */
export const COVER_SIDE = 320;
export const COVER_MAX = 24 * 1024;

const TYPES = {
  "image/webp": (b) => b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP",
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": (b) => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v),
  "image/gif": (b) => ["GIF87a", "GIF89a"].includes(ascii(b, 0, 6)),
};

function ascii(bytes, from, to) {
  return String.fromCharCode(...bytes.slice(from, to));
}

/** The first bytes of a base64 text, or `null` if it is not base64. */
function firstBytes(base64, count = 16) {
  if (base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return null;
  const binary = atob(base64.slice(0, Math.ceil((count * 4) / 3 / 4) * 4));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

/** The type of a `data:` image whose first bytes match it (WebP, JPEG, PNG, GIF), or `null`. */
function imageType(dataUrl) {
  const match = /^data:(image\/[a-z]+);base64,(.+)$/.exec(dataUrl);
  if (!match || !TYPES[match[1]]) return null;
  const bytes = firstBytes(match[2]);
  return bytes && TYPES[match[1]](bytes) ? match[1] : null;
}

const side = (n) => Number.isInteger(n) && n >= 1 && n <= COVER_SIDE;

/**
 * The cover's `data:` address if the document is a cover the skill may show: a WebP, JPEG or
 * PNG whose first bytes match its type, within the weight, with whole sizes up to 320 px (COVER_SIDE).
 * Anything else (another type, an address on the web, broken base64): `null`.
 */
export function validCover(doc) {
  if (!doc || typeof doc !== "object" || typeof doc.dataUrl !== "string") return null;
  if (doc.dataUrl.length > COVER_MAX || !side(doc.larghezza) || !side(doc.altezza)) return null;
  const type = imageType(doc.dataUrl);
  return type && type !== "image/gif" ? doc.dataUrl : null;
}

/** The size of the redrawn cover: the longest side at most 320 px (COVER_SIDE), never enlarged. */
export function coverSize(width, height) {
  const scale = Math.min(1, COVER_SIDE / Math.max(width, height));
  return { larghezza: Math.max(1, Math.round(width * scale)), altezza: Math.max(1, Math.round(height * scale)) };
}

/** The key of a game's cover: its product on the site (two editions share it), or `null`. */
export function coverKey(data) {
  const key = data?.prodotto == null ? "" : String(data.prodotto);
  return /^[A-Za-z0-9._:-]{1,128}$/.test(key) ? key : null;
}

const QUALITIES = [0.8, 0.65, 0.5, 0.35, 0.2];

/**
 * Redraws an image (a `data:` address from personal.net.image) as a small cover: WebP, or
 * JPEG where the canvas cannot make WebP, lowering the quality until it fits the weight.
 * `load(src)` gives `{ width, height }`; `draw(img, w, h, type, quality)` gives a `data:`
 * address (as canvas.toDataURL). `null` when it cannot be read or never fits.
 */
export async function shrink(dataUrl, { load, draw }) {
  let img;
  try {
    img = await load(dataUrl);
  } catch {
    return null;
  }
  const { larghezza, altezza } = coverSize(img.width, img.height);
  for (const type of ["image/webp", "image/jpeg"]) {
    for (const quality of QUALITIES) {
      const out = draw(img, larghezza, altezza, type, quality);
      // A canvas without WebP answers with PNG: then JPEG.
      if (!out.startsWith(`data:${type};`)) break;
      const doc = { dataUrl: out, larghezza, altezza };
      if (validCover(doc)) return doc;
    }
  }
  return null;
}

/** The errors of `personal.net.image` about that image alone (too heavy, not an image). */
const THIS_IMAGE = new Set(["too_large", "not_image"]);

/**
 * Asks once per product, in the queue as an automatic request, for a game's cover (the image
 * its page indicates), and gives it to `save(key, doc)` with `fonte`, that address (1.2.2); `save`
 * says whether it kept it (one not kept may be asked again). `image(url)`:
 * personal.net.image; `trusted(url)`: the address if it is an image of the site the skill
 * trusts, otherwise `null`; `shrink(dataUrl)`; `wanted(key)`: whether the cover is still
 * wanted when its turn comes. One left out at its turn was not asked to the site: it may be
 * asked again. After an error, unless it is about that image alone, no other cover is asked
 * for until the skill opens again: the site may be saying to slow down. A cover asked from the
 * sheet of a game chosen in the site, not in the list (`fromSite`), goes ahead of the automatic
 * ones (`byHand`), and leaves at once, outside the queue, if `outsidePace(url)` says its image is
 * outside the pace of the skill. A cover already waiting in the queue as an automatic one moves
 * ahead of them (`byHand`) when its game is then chosen in the site.
 */
export function createCovers({ queue, image, trusted, shrink: redraw, save, wanted = () => true, outsidePace = () => false }) {
  // `asked`: asked once, in the queue or done; `pending`: in the queue or in flight.
  const asked = new Set();
  const pending = new Set();
  // `promote` of the requests waiting in the queue, by key (see `accoda` in coda.js).
  const promotions = new Map();
  let stopped = false;
  return {
    request(data, { fromSite = false } = {}) {
      const key = coverKey(data);
      const url = trusted(data?.immagine);
      if (stopped || !key || !url) return Promise.resolve();
      if (asked.has(key)) {
        if (fromSite) promotions.get(key)?.("byHand");
        return Promise.resolve();
      }
      const immediate = fromSite && outsidePace(url);
      if (immediate && !wanted(key)) return Promise.resolve();
      asked.add(key);
      pending.add(key);
      const turn = immediate
        ? Promise.resolve().then(() => image(url))
        : queue.accoda(() => image(url), {
            byHand: fromSite,
            utile: () => !stopped && wanted(key),
            onQueued: (promote) => promotions.set(key, promote),
          });
      return turn
        .then(async (img) => {
          // Skipped at its turn, or arrived and not kept (`save` says so): it may be asked again.
          if (img === undefined) return asked.delete(key);
          const doc = img && (await redraw(img.dataUrl));
          if (doc && !(await save(key, { ...doc, fonte: url }))) asked.delete(key);
        })
        .catch((error) => {
          if (!THIS_IMAGE.has(error?.code)) stopped = true;
        })
        .finally(() => {
          pending.delete(key);
          promotions.delete(key);
        });
    },
    /** The cover of `key` was dropped (its game removed): it may be asked for again, once the
     * request in the queue, if any, is over (at most one per game). */
    forget(key) {
      if (!pending.has(key)) asked.delete(key);
    },
  };
}

/**
 * What a sheet does for its game's cover once the prices arrived (1.2.2): "ask" for it, use
 * the one in `memory` ("memory"), give the saved one its reference ("mark"), or nothing
 * (`null`). The reference is always the address of the image the game's page indicates
 * (`page`, trusted). `saved`: the valid saved cover; `source`: its
 * reference, absent in a cover saved before 1.2.2 (kept, and marked with the page's: an image
 * changed on the site before then shows at the next change); `memory`: a cover the sheet
 * already has, asked before.
 */
export function sheetCoverStep({ page, saved, source, memory }) {
  if (!page) return null;
  if (saved) return typeof source !== "string" ? "mark" : source !== page ? "ask" : null;
  return memory ? "memory" : "ask";
}

/**
 * The cover a game sheet shows: the saved one, else the one the sheet already shows for the
 * same game. A sheet drawn again (another edition, a shop avoided) must not empty its frame:
 * the saved cover may have gone with «Togli dalla lista» while the new one waits its turn.
 */
export const sheetCover = ({ saved, shown }) => saved ?? shown ?? undefined;
