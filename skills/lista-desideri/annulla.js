// Undo of a removal: what to put back, the time left and the texts. No DOM, no
// timers, no clock: time arrives in the arguments (ms). The state is a plain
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
