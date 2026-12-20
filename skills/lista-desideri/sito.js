// The end of a search in the site opened inside the app (personal.site.pick, SPEC-002: the
// skill no longer searches by itself): what the skill does with the answer. No DOM here, so
// it runs in Node too.

import { paginaDelSito } from "./aks.js";

export const OPENING = "Apro il sito…";
export const NO_SITE = "Su questo dispositivo la ricerca nel sito non c'è. La lista e i suoi prezzi funzionano come sempre.";

/**
 * What to do with the end of a search: `end` is the answer of `personal.site.pick`
 * (`{ outcome: "picked", url }` or `{ outcome: "closed", reason }`), or `{ error }` when it
 * refused. `button` is the name of the command used, shown in the messages. Returns
 * `{ kind, searched, url?, text? }`: "open" a game, "say" a message, "quiet" (the user closed
 * the site) or "ignore" (a search already open). `searched`: whether the text becomes the last
 * one searched (any answer of the site, never a refusal).
 */
export function siteStep(end, button) {
  if (end?.outcome === "picked") {
    const url = paginaDelSito(end.url);
    if (url) return { kind: "open", searched: true, url };
    return { kind: "say", searched: true, text: "La skill non può leggere la pagina che hai scelto. Cerca un altro gioco." };
  }
  if (end?.outcome === "closed") {
    if (end.reason === "button" || end.reason === "back") return { kind: "quiet", searched: true };
    const text = end.reason === "left"
      ? `La ricerca si è chiusa perché il sito ha aperto un altro indirizzo. Tocca «${button}» per cercare di nuovo.`
      : `La ricerca si è chiusa da sola. Tocca «${button}» per riprovare.`;
    return { kind: "say", searched: true, text };
  }
  const code = end?.error?.code;
  if (code === "busy") return { kind: "ignore", searched: false };
  if (code === "unavailable") return { kind: "say", searched: false, text: NO_SITE };
  return { kind: "say", searched: false, text: `Il sito non si è aperto. Tocca di nuovo «${button}».` };
}

/** «Torna alla ricerca» shows when there is a last text searched and the field is empty (not even a space). */
export const showsReturn = (last, typed) => typeof last === "string" && last !== "" && typed === "";
