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

/**
 * Asks once per product, in the queue as an automatic request, for a game's cover (the image
 * its page indicates), and gives it to `save(key, doc)` with `fonte`, that address (1.2.2); `save`
 * says whether it kept it (one not kept may be asked again). `image(url)`:
 * personal.net.image; `trusted(url)`: the address if it is an image of the site the skill
 * trusts, otherwise `null`; `shrink(dataUrl)`; `wanted(key)`: whether the cover is still
 * wanted when its turn comes. One left out at its turn was not asked to the site: it may be
 * asked again. After an error no other cover is asked for until the skill opens again: the
 * site may be saying to slow down.
 */
export function createCovers({ queue, image, trusted, shrink: redraw, save, wanted = () => true }) {
  // `asked`: asked once, in the queue or done; `pending`: in the queue or in flight.
  const asked = new Set();
  const pending = new Set();
  let stopped = false;
  return {
    request(data) {
      const key = coverKey(data);
      const url = trusted(data?.immagine);
      if (stopped || !key || !url || asked.has(key)) return Promise.resolve();
      asked.add(key);
      pending.add(key);
      return queue
        .accoda(() => image(url), { utile: () => !stopped && wanted(key) })
        .then(async (img) => {
          // Skipped at its turn, or arrived and not kept (`save` says so): it may be asked again.
          if (img === undefined) return asked.delete(key);
          const doc = img && (await redraw(img.dataUrl));
          if (doc && !(await save(key, { ...doc, fonte: url }))) asked.delete(key);
        })
        .catch(() => {
          stopped = true;
        })
        .finally(() => pending.delete(key));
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
 * (`page`, trusted), wherever the saved pixels came from (Cala, 08/12/2026): the search's
 * come from the CDN, the page's from www. `saved`: the valid saved cover; `source`: its
 * reference, absent in a cover saved before 1.2.2 (kept, and marked with the page's: an image
 * changed on the site before then shows at the next change); `memory`: a cover the sheet
 * already has (the search's, or one asked before).
 */
export function sheetCoverStep({ page, saved, source, memory }) {
  if (!page) return null;
  if (saved) return typeof source !== "string" ? "mark" : source !== page ? "ask" : null;
  return memory ? "memory" : "ask";
}

/**
 * How many search covers stay in memory: past it, the oldest goes, and a result that shows it
 * again asks for it once more.
 */
export const SEARCH_COVERS_MAX = 120;

/**
 * The covers of the search results (the user's choice, 01/12/2026): asked all together with
 * personal.net.image (the app checks them, and its pace does not cover the images' host), kept
 * in memory from one search to the next for as long as the skill is open, at most
 * `SEARCH_COVERS_MAX` (past it the oldest goes). A cover already downloaded or already asked
 * is not asked again; one pushed out by the cap is asked again, once, when a result shows it
 * again; one that fails is not retried until the skill is reopened. Nothing is saved.
 * `onLoad(key, url)` when one arrives (SPEC 1.2.5, decision 6).
 */
export function createSearchCovers({ image, trusted, onLoad = () => {} }) {
  const loaded = new Map();
  const asked = new Set();
  return {
    get: (key) => loaded.get(key),
    load(results) {
      for (const result of results) {
        const key = coverKey({ prodotto: result?.id });
        const url = trusted(result?.immagine);
        if (!key || !url) continue;
        if (loaded.has(key)) {
          // A cover shown again counts as the newest, so the open search keeps its own when
          // the cap pushes one out.
          const kept = loaded.get(key);
          loaded.delete(key);
          loaded.set(key, kept);
          continue;
        }
        if (asked.has(key)) continue;
        asked.add(key);
        // `new Promise` turns a synchronous throw of `image` into a rejection, and calls it now.
        new Promise((ok) => ok(image(url)))
          .then((img) => {
            if (typeof img?.dataUrl !== "string" || !imageType(img.dataUrl)) return;
            loaded.set(key, img.dataUrl);
            // A Map keeps the order of arrival: the first key is the oldest.
            if (loaded.size > SEARCH_COVERS_MAX) {
              const oldest = loaded.keys().next().value;
              loaded.delete(oldest);
              // Out of `asked` too, so a result that shows it again asks for it (once: it is back in `asked`).
              asked.delete(oldest);
            }
            onLoad(key, img.dataUrl);
          })
          .catch(() => {});
      }
    },
  };
}

/**
 * The cover a game sheet shows: the saved one, else the one of the open search, else the one
 * the sheet already shows for the same game. A sheet drawn again (another edition, a shop
 * avoided) must not empty its frame: the saved cover may have gone with «Togli dalla lista»
 * while the new one waits its turn, and the search one may be past `SEARCH_COVERS_MAX`.
 */
export const sheetCover = ({ saved, search, shown }) => saved ?? search ?? shown ?? undefined;
