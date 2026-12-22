// Where the title of a list row goes (decided on 09/12/2026), as a choice on widths alone, so that it
// can be tested without a page.

/**
 * Beside the prices when the whole title fits there; else on a line of its own, as wide as the
 * row, with the prices starting under it; when it does not fit even there it runs. Widths in CSS
 * pixels: `text` the title's own width, `beside` the room up to the first price, `whole` the room
 * up to the row's right edge. Half a pixel of tolerance: widths are not whole pixels.
 */
export function titleLayout(text, beside, whole) {
  const fits = (room) => text <= room + 0.5;
  if (fits(beside)) return { under: false, room: beside, runs: false };
  return { under: true, room: whole, runs: !fits(whole) };
}
