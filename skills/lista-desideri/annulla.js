// Undo of a removal: what to put back, the time left and the texts. No DOM, no
// timers, no clock: time arrives in the arguments (ms), and the archive arrives in the
// arguments too (collections with async get, put, delete, list). The state is a plain
// object and is never mutated: every step returns a new one.

export const SECONDI = 5; // default
const MINIMO = 3;
const MASSIMO = 99;

export function secondi(valore) {
  if (typeof valore !== "number" || !Number.isFinite(valore)) return SECONDI;
  return Math.min(MASSIMO, Math.max(MINIMO, Math.round(valore)));
}

export function rimozione({ voci, copertine, titolo, piattaforma, secondi, t }) {
  return {
    voci: structuredClone(voci),
    copertine: structuredClone(copertine),
    titolo,
    piattaforma,
    secondi,
    durata: secondi * 1000,
    consumato: 0, // ms already spent before the last pause
    ripartito: t, // when the count last started running; null while paused
    motivi: [], // pause reasons currently active
  };
}

export function resta(stato, t) {
  const corso = stato.ripartito === null ? 0 : Math.max(0, t - stato.ripartito);
  return Math.max(0, stato.durata - stato.consumato - corso);
}

export function scaduta(stato, t) {
  return resta(stato, t) === 0;
}

export function pausa(stato, motivo, t) {
  if (stato.motivi.includes(motivo)) return stato;
  if (stato.motivi.length > 0) return { ...stato, motivi: [...stato.motivi, motivo] };
  return {
    ...stato,
    consumato: stato.durata - resta(stato, t),
    ripartito: null,
    motivi: [motivo],
  };
}

export function riprendi(stato, motivo, t) {
  if (!stato.motivi.includes(motivo)) return stato;
  const motivi = stato.motivi.filter((m) => m !== motivo);
  return { ...stato, motivi, ripartito: motivi.length === 0 ? t : null };
}

export function testi(stato) {
  const dove = stato.piattaforma ? ` per ${stato.piattaforma}` : "";
  const avviso = `${stato.titolo}${dove} tolto dalla lista.`;
  return {
    avviso,
    annuncio: `${avviso} Puoi annullare per ${stato.secondi} secondi.`,
    tornato: `${stato.titolo} è di nuovo in lista.`,
  };
}

export function bottone(stato, t) {
  const mancano = resta(stato, t);
  if (mancano === 0) return "Annulla";
  return `Annulla (${Math.max(1, Math.ceil(mancano / 1000))} s)`;
}

export function daRimettere(stato, presenti) {
  return {
    voci: structuredClone(stato.voci.filter((v) => !presenti.voci.has(v.id))),
    copertine: structuredClone(stato.copertine.filter((c) => !presenti.copertine.has(c.key))),
  };
}

const motivo = (e) => (e instanceof Error ? e : new Error(String(e)));

/**
 * Deletes the entries and, of their covers, the ones no document of the list uses any more.
 * Records what the archive held when it deleted (not the copy the row showed), so that
 * `rimetti` can put it back. A failure goes in `errori`; the other entries go on.
 * Returns { voci, copertine, libere (keys of the covers nobody uses), errori }.
 */
export async function togli(voci, { desideri, copertine, chiaveCopertina }) {
  const errori = [];
  const tolte = (await Promise.allSettled(voci.map(async ({ id }) => {
    const doc = await desideri.get(id);
    if (!doc) return null;
    await desideri.delete(id);
    return { id, data: doc.data };
  }))).flatMap((esito) => {
    if (esito.status === "rejected") errori.push(motivo(esito.reason));
    return esito.status === "fulfilled" && esito.value ? [esito.value] : [];
  });

  const chiavi = [...new Set(tolte.map((v) => chiaveCopertina(v.data)).filter(Boolean))];
  const libere = [];
  const copertineTolte = [];
  if (chiavi.length) {
    let rimaste = null;
    try {
      rimaste = await desideri.list();
    } catch (e) {
      errori.push(motivo(e));
    }
    if (rimaste) {
      const usate = new Set(rimaste.map((d) => chiaveCopertina(d.data)).filter(Boolean));
      libere.push(...chiavi.filter((k) => !usate.has(k)));
      for (const esito of await Promise.allSettled(libere.map(async (key) => {
        const doc = await copertine.get(key);
        if (!doc) return null;
        await copertine.delete(key);
        return { key, data: doc.data };
      }))) {
        if (esito.status === "rejected") errori.push(motivo(esito.reason));
        else if (esito.value) copertineTolte.push(esito.value);
      }
    }
  }
  return { voci: tolte, copertine: copertineTolte, libere, errori };
}

/**
 * Puts back what `stato` holds and the archive lacks: each document is read and written at
 * once if missing, never over one that is there. Never rejects: failures go in `errori`, so a
 * second call writes only what is still missing.
 */
export async function rimetti(stato, { desideri, copertine }) {
  const dove = (raccolta, id, data) => async () => {
    if (await raccolta.get(id)) return;
    await raccolta.put(id, data);
  };
  const compiti = [
    ...stato.voci.map((v) => dove(desideri, v.id, v.data)),
    ...stato.copertine.map((c) => dove(copertine, c.key, c.data)),
  ];
  const esiti = await Promise.allSettled(compiti.map((f) => f()));
  return { errori: esiti.filter((e) => e.status === "rejected").map((e) => motivo(e.reason)) };
}
