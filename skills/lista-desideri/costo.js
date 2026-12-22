// The cost of the list: one platform per game (decided on 04/12/2026). Pure functions, no DOM and
// no SDK. The user may choose the platform of a game that counts: `conta: true` on at most one
// document of its group (`gruppo`, piattaforme.js). Nothing is chosen by itself, neither when
// a game enters the list nor when a platform is added. With no choice, the platform with the
// lowest best price counts; once the chosen platform leaves the list, the same.

const cents = (voce) => (Number.isSafeInteger(voce?.data?.migliore?.centesimi) ? voce.data.migliore.centesimi : null);

/** True if the entry has a best price, the only kind that counts in the cost. */
export const priced = (voce) => cents(voce) !== null;

/** True if the user chose this document's platform for the cost: only `conta: true`. */
export const isChosen = (dati) => dati?.conta === true;

/** The entry with the lowest best price, or `null` when none has a price. */
const cheapest = (voci) => voci.filter((v) => cents(v) !== null).sort((a, b) => cents(a) - cents(b))[0] ?? null;

/**
 * The platform of a game (`voci`: all its entries in the list) that counts in the cost:
 * `{ voce, scelta, attesa }`; `null` for no entries. `scelta`: true when it is the one the user
 * chose. `attesa`: the chosen entry when it has no best price now and another counts in its
 * place (decided on 04/12/2026): the choice stays saved and counts again as soon as it has a price.
 * - A game on one platform counts with it; its choice is not shown.
 * - A chosen platform with a price counts; more documents with `conta` (written on two
 *   devices): the cheapest of them.
 * - Otherwise the platform with the lowest best price among those that have one.
 * - No platform with a price: the rule of the list for entries without a price, the game adds
 *   nothing (the chosen one, if any, stays the one shown).
 */
export function counted(voci) {
  if (!voci.length) return null;
  if (voci.length === 1) return { voce: voci[0], scelta: false, attesa: null };
  const chosen = voci.filter((v) => isChosen(v.data));
  const chosenNow = cheapest(chosen);
  if (chosenNow) return { voce: chosenNow, scelta: true, attesa: null };
  const cheap = cheapest(voci);
  if (cheap) return { voce: cheap, scelta: false, attesa: chosen[0] ?? null };
  return chosen.length ? { voce: chosen[0], scelta: true, attesa: null } : { voce: voci[0], scelta: false, attesa: null };
}

/** What a game adds to the cost of the list: the best price of the platform that counts. */
export const gameCost = (voci) => cents(counted(voci)?.voce) ?? 0;

/** The cost of the list: `giochi` are the entries of each game. */
export const listCost = (giochi) => giochi.reduce((somma, voci) => somma + gameCost(voci), 0);

/**
 * The documents to write so that the platform of entry `id` counts for its game (`null`: back
 * to the cheapest): `[{ id, data }]`, only those that change. `voci`: all the game's entries
 * in the list, not only those a filter shows.
 */
export function choose(voci, id) {
  return voci.flatMap((v) => {
    const want = v.id === id;
    if (want ? isChosen(v.data) : !Object.hasOwn(v.data ?? {}, "conta")) return [];
    const { conta, ...resto } = v.data;
    return [{ id: v.id, data: want ? { ...resto, conta: true } : resto }];
  });
}
