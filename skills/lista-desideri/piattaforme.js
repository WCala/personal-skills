// The platforms of a game: the «Platforms» row of a product page (the links to the same game
// on the other platforms), the id of the product a page is about, and the block of the list
// a game belongs to. Pure functions: the page arrives already parsed (DOMParser in the skill,
// happy-dom in the tests), so no HTML is read by hand.
//
// A block is the documents of the list with the same `gruppo`: one per platform. `gruppo` is
// created at the first save, from the id of the first product saved, and never computed
// again (aks.js, documentoDesiderio).

import { cambiata, edizionePredefinita, paginaDelSito } from "./aks.js";

/**
 * The platforms the row may name: `label` as the site writes it (the text to read), the
 * site's `id`, the `nome` the list saves, and `breve` as the skill shows it. Only those
 * seen; any other label is not shown.
 */
export const PLATFORMS = [
  { label: "PC", id: "pc", nome: "PC", breve: "PC" },
  { label: "PS4", id: "playstation-4", nome: "PlayStation 4", breve: "PS4" },
  { label: "PS5", id: "playstation-5", nome: "PlayStation 5", breve: "PS5" },
  { label: "Xbox One", id: "xbox-one", nome: "Xbox One", breve: "Xbox One" },
  { label: "Xbox Series X", id: "xbox-series-x", nome: "Xbox Series X|S", breve: "Xbox Series X|S" },
  { label: "Switch", id: "switch", nome: "Switch", breve: "Switch" },
  { label: "Switch 2", id: "switch-2", nome: "Switch 2", breve: "Switch 2" },
];

/** The short name of a platform (`{ id, nome }`) from its id: «PS5» for «PlayStation 5»; else its own name. */
export const shortName = (piattaforma) => PLATFORMS.find((p) => p.id === piattaforma?.id)?.breve ?? String(piattaforma?.nome ?? "");

// Shorter names to try when the short name does not fit, longest first, by platform id.
const SHORTER = { "xbox-series-x": ["Xbox Series", "X|S"] };

/** The names of a platform to try, longest first: its short name, then the shorter ones. */
export const shortNames = (piattaforma) => [shortName(piattaforma), ...(SHORTER[piattaforma?.id] ?? [])];

/** The full name of a platform, from its id: never the name saved or read from the site. Else its own name. */
export const platformName = (piattaforma) => PLATFORMS.find((p) => p.id === piattaforma?.id)?.nome ?? String(piattaforma?.nome ?? "");

/**
 * The same page of the site written in different ways (with or without the last slash, in
 * capitals) gives the same key; `null` for what is not a page the skill can read.
 */
export function pageKey(link) {
  const page = paginaDelSito(link);
  if (!page) return null;
  const url = new URL(page);
  return `${url.origin}${url.pathname.replace(/\/+$/, "").toLowerCase()}`;
}

/** The cell with the platforms of a product page, or `null`. */
function platformsCell(doc) {
  const label = [...doc.querySelectorAll(".game-info-table-label")].find((n) => n.textContent.trim() === "Platforms");
  const value = label?.nextElementSibling;
  return value?.classList.contains("game-info-table-value") ? value : null;
}

/**
 * The «Platforms» row of a product page (`doc`, the page parsed; `pagina`, its address):
 * `[{ id, nome, breve, pagina, questa }]` in the row's order. `questa` is the platform of the
 * page itself, the one without a link. A label not in PLATFORMS, a second time the same
 * platform, or a link that is not a page of the site are left out. No row: an empty list.
 */
export function readPlatforms(doc, pagina) {
  const value = platformsCell(doc);
  if (!value) return [];
  const found = [];
  for (const node of value.children) {
    const text = node.textContent.trim().replace(/\s*,$/, "");
    const known = PLATFORMS.find((p) => p.label === text);
    if (!known || found.some((p) => p.id === known.id)) continue;
    const questa = node.tagName === "SPAN" && node.classList.contains("platform-no-link");
    const link = questa ? paginaDelSito(pagina) : node.tagName === "A" ? paginaDelSito(node.getAttribute("href")) : null;
    if (link) found.push({ id: known.id, nome: known.nome, breve: known.breve, pagina: link, questa });
  }
  return found;
}

/** The JSON-LD `Product` block of a page, or `null`. */
function productBlock(doc) {
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(script.textContent);
      if (data?.["@type"] === "Product") return data;
    } catch {
      // Another block that does not read: not the one we look for.
    }
  }
  return null;
}

/**
 * The id of the product a page is about: `sku` of the JSON-LD `Product` block, which must be
 * the same as the page's `productId`. Otherwise the page has changed (or is not a product).
 */
export function readProductId(doc) {
  const product = productBlock(doc);
  const ids = [...doc.querySelectorAll("script:not([type])")]
    .map((s) => s.textContent.match(/\bproductId\s*=\s*([0-9]{1,16})\b/)?.[1])
    .filter(Boolean);
  const sku = typeof product?.sku === "string" && /^[0-9]{1,16}$/.test(product.sku) ? Number(product.sku) : NaN;
  if (!Number.isSafeInteger(sku) || new Set(ids).size !== 1 || Number(ids[0]) !== sku) throw cambiata("manca l'id del prodotto");
  return sku;
}

/** The end of the address of an account page. */
const ACCOUNT_PAGE = "-account-compare-prices";

/**
 * The game of a page chosen in the site (SPEC-002), in the shape of a result of the search
 * (`leggiRicerca`, without a cover). `doc`: the page parsed; `pagina`: its address. An error
 * with `soloQuestaPagina` when the page does not give what the skill needs.
 */
export function readGame(doc, pagina) {
  const refuse = (message) => Object.assign(new Error(message), { soloQuestaPagina: true });
  const cannot = () => refuse("La skill non riesce a leggere questa pagina. Scegli un'altra versione del gioco.");
  const page = paginaDelSito(pagina);
  let id;
  try {
    id = readProductId(doc);
  } catch {
    throw cannot();
  }
  const product = productBlock(doc);
  const title = typeof product?.name === "string" ? product.name.trim() : "";
  if (!title || !page) throw cannot();
  const row = readPlatforms(doc, page);
  const account = pageKey(page).endsWith(ACCOUNT_PAGE);
  // An account page's row is the game's, all links: its platform is the one of the same address
  // without «-account» (seen on the site on 21/12/2026).
  const sameGame = account ? pageKey(page).slice(0, -ACCOUNT_PAGE.length) + "-compare-prices" : null;
  const own = row.find((p) => p.questa) ?? row.find((p) => sameGame && pageKey(p.pagina) === sameGame);
  if (!own) {
    // The page names its platform, but not one the skill knows.
    if (platformsCell(doc)?.querySelector("span.platform-no-link")) throw refuse("La skill non riconosce la piattaforma di questo gioco.");
    throw cannot();
  }
  const category = product.category?.name;
  const said = (word) => typeof category === "string" && new RegExp(`\\b${word}\\b`, "i").test(category);
  // A program is «software», the kind the search gave it up to 1.2.5. Anything else is a game.
  const tipo = said("dlc") ? "dlc" : account ? "account" : said("software") ? "software" : "game";
  return { id, titolo: title, pagina: page, tipo, piattaforma: { id: own.id, nome: own.nome }, immagine: null };
}

/**
 * The address to read for a page chosen in the site: the saved one when the page is of an entry
 * of the list, since the link in the site may be written in another way (a slash, a capital).
 */
export function savedPage(lista, link) {
  const key = pageKey(link);
  return lista.map((v) => v.data?.pagina).find((page) => pageKey(page) === key) ?? link;
}

const text = (value) => (typeof value === "string" && value ? value : null);
/** The block of a list document; a document without `gruppo` is a block of its own. */
export const groupOf = (dati) => text(dati?.gruppo) ?? (Number.isSafeInteger(dati?.prodotto) ? String(dati.prodotto) : null);

/**
 * The block a game belongs to, given its product id and the pages of its «Platforms» row:
 * the `gruppo` of the documents of the list for that product or for one of those pages. If
 * there are more (two devices saved two platforms at the same time), the one of the entry
 * added first. `null` when none is in the list.
 */
export function findGroup(lista, prodotto, pagine = []) {
  const keys = new Set(pagine.map(pageKey).filter(Boolean));
  const found = lista.filter((v) => v.data && (v.data.prodotto === prodotto || keys.has(pageKey(v.data.pagina))) && groupOf(v.data));
  return found.length ? groupOf(addedFirst(found).data) : null;
}

/** The entry added first (by `aggiunto`): it gives a game its title and cover. */
export const addedFirst = (voci) => [...voci].sort((a, b) => String(a.data?.aggiunto ?? "").localeCompare(String(b.data?.aggiunto ?? "")))[0];

/** The entries of the list in a block. */
export const inGroup = (lista, gruppo) => (gruppo ? lista.filter((v) => groupOf(v.data) === gruppo) : []);

/**
 * The edition to show on another platform: the one with the same name, else the one the sheet
 * opens on (edizionePredefinita: an edition with real prices before one with only placeholders,
 * the Standard first); `null` if none is on sale.
 */
export function editionFor(prodotto, nome) {
  return prodotto.edizioni.find((x) => x.nome === nome)?.id ?? edizionePredefinita(prodotto);
}
