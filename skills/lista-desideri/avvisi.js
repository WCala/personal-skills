// Gli avvisi al tocco di «Aggiungi»: che cosa chiedere e che cosa dire prima di mettere in
// lista un gioco la cui offerta migliore ha un problema di regione, o che segue gli account.
// Solo funzioni pure: le finestre le disegna app.js. Gli aggiornamenti automatici non
// passano da qui.

import { inArrivo, migliorOfferta, seguite } from "./aks.js";
import { prezzoTesto } from "./formato.js";
import { avoided, ignored } from "./negozi.js";
import { nelPaese, soldIn, statoOfferta } from "./regioni.js";
import { onlyType, typesLabel } from "./tipi.js";

/** Ciò che si dice prima di seguire gli account. */
export const AVVISO_ACCOUNT = "Un account non è una chiave: compri l'accesso a un account di altri, e il gioco non va sul tuo.";

/**
 * Che cosa serve prima di aggiungere l'edizione alla lista, per i tipi seguiti (`scelta`).
 * - `conferma`: `null`, oppure la domanda da fare. `tipo` "nessuna-chiave" (aggiungere lo
 *   stesso?) o "da-verificare" (evitare `negozio`, che ha l'id `idNegozio`?), con il `testo`.
 * - `nota`: `null`, oppure l'informazione da dare dopo l'aggiunta, senza chiedere nulla.
 * Dopo «Evita» si chiama di nuovo, con il negozio tra gli evitati: può chiedere del successivo.
 * `contesto.segnabili`: gli id dei negozi che l'utente può segnare nell'impostazione «Negozi».
 */
export function controlloAggiunta(prodotto, scelta, contesto) {
  const { paese } = contesto;
  const migliore = migliorOfferta(prodotto, scelta, contesto);
  if (!migliore) {
    // Not out yet and nothing followed: add without questions, the reason is not the region.
    if (seguite(prodotto, scelta).length === 0 && inArrivo(prodotto, scelta.edizione)) return { conferma: null, nota: null };
    const nessuna = onlyType(scelta.tipi, "chiavi") ? "Nessuna chiave di questa edizione si attiva" : `Nessuna offerta di questa edizione (${typesLabel(scelta.tipi)}) si può usare`;
    const testo = `${nessuna} ${nelPaese(paese)}. Vuoi aggiungerlo lo stesso? Lo seguirò finché ne compare una.`;
    return { conferma: { tipo: "nessuna-chiave", testo }, nota: null };
  }

  let conferma = null;
  const idNegozio = String(migliore.idNegozio);
  // Account e dischi: nessuna domanda. E solo per un negozio che si può davvero evitare.
  const evitabile = !migliore.ufficiale && contesto.segnabili.has(idNegozio) && !["account", "disco"].includes(migliore.tipo);
  if (evitabile && statoOfferta(migliore, paese) === "da-verificare") {
    const venduto = migliore.regione ? `come «${migliore.regione}»` : "senza indicare la regione";
    const poi = migliorOfferta(prodotto, scelta, { ...contesto, segni: { ...contesto.segni, [idNegozio]: "no" } });
    const seEvitato = poi
      ? `il prezzo migliore sarà ${prezzoTesto(poi.centesimi)} (${poi.negozio})`
      : `non resta nessuna offerta che si può usare ${nelPaese(paese)}`;
    conferma = {
      tipo: "da-verificare",
      negozio: migliore.negozio,
      idNegozio,
      testo: `Il prodotto è venduto su ${migliore.negozio} ${venduto}: non so se si attiva ${nelPaese(paese)}. Vuoi evitare questo sito? Se lo eviti, ${seEvitato}.`,
    };
  }

  // La più economica tra le offerte seguite dei negozi non evitati: se nel paese non si attiva, lo si dice.
  const economica = seguite(prodotto, scelta).find((o) => !avoided(o, contesto) && !ignored(o, scelta, contesto));
  let nota = null;
  if (economica && statoOfferta(economica, paese) === "no") {
    // Se a escluderla è il negozio (PS Store ES, Ubisoft Store DE) si nomina quello, altrimenti la regione.
    const dove = soldIn(economica) ? `su ${economica.negozio}` : `in ${economica.regione}`;
    const usata = [migliore.negozio, migliore.regione].filter(Boolean).join(", ");
    nota = `La più economica non è attivabile nel tuo paese (${prezzoTesto(economica.centesimi)} ${dove}): in lista uso ${prezzoTesto(migliore.centesimi)} (${usata}).`;
  }
  return { conferma, nota };
}

/**
 * Il percorso di «Aggiungi», dalla prima domanda alla decisione. Riceve da fuori come
 * interagire: `contesto()` (chi compra, in quel momento), `chiedi(conferma)` (la risposta
 * dell'utente: "aggiungi", "tieni", "evita", oppure `null` per annullare) ed
 * `evita(idNegozio, negozio)` (mette il negozio tra gli evitati). Se tra i tipi seguiti ci
 * sono gli account, prima lo si dice (`tipo` "account"). Dopo «Evita» il controllo riparte e
 * può chiedere del negozio successivo. Restituisce `{ aggiungere, nota }`: la nota vale per
 * il prezzo che va in lista.
 */
export async function percorsoAggiunta(prodotto, scelta, { contesto, chiedi, evita }) {
  if (scelta.tipi.includes("account") && !(await chiedi({ tipo: "account", testo: AVVISO_ACCOUNT }))) return { aggiungere: false, nota: null };
  let appenaEvitato = null;
  for (;;) {
    const { conferma, nota } = controlloAggiunta(prodotto, scelta, contesto());
    if (!conferma) return { aggiungere: true, nota };
    // Lo stesso negozio di nuovo migliore subito dopo «Evita»: non è stato evitato davvero.
    if (conferma.idNegozio && conferma.idNegozio === appenaEvitato) throw new Error(`Non sono riuscito a evitare ${conferma.negozio}.`);
    const risposta = await chiedi(conferma);
    if (!risposta) return { aggiungere: false, nota: null };
    if (risposta !== "evita") return { aggiungere: true, nota };
    await evita(conferma.idNegozio, conferma.negozio);
    appenaEvitato = conferma.idNegozio;
  }
}
