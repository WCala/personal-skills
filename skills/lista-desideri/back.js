// Where «Back» from the app goes inside the skill (personal.app.onBack): one step at a
// time. `null` on the first page, the list: there the app goes to its Home.

/**
 * `view`: the skill's view (`document.body.dataset.vista`); `dialogOpen`: one of the skill's
 * own dialogs is open. Returns "dialog" (close it, as «Annulla»), "sheet" (back to where
 * the game's sheet was opened from), "results" (back to the list) or `null`.
 */
export function backStep({ view, dialogOpen }) {
  if (dialogOpen) return "dialog";
  if (view === "scheda") return "sheet";
  if (view === "risultati") return "results";
  return null;
}
