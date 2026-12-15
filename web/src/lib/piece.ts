// The recipe for a minted piece (decided 2026-12-15: 3,000 dots, the user wanted more of the art's detail). The Studio preview, the site's example art and the
// mint server all use these numbers, so a preview is the same size as what gets minted.
// Tests: below 2,000 dots a face stops reading; 3,000 keeps more of the art. 1,000 terms redraw a 3,000-dot
// line within ~11% of the gap between dots; stored as int16 pairs that is 8 KB a piece (~1.8M gas).
// One size on every device: the equation is what is minted, so it can't depend on the screen.
export const PIECE = {
  dots: 3000, // stipple points, so one line through 3,000 dots
  terms: 1000, // |k| <= 1,000, so 2,001 circles
  lloyd: 25, // Lloyd relaxation passes in the stipple
  seed: 7, // stipple random seed
} as const;

/** Number of circles (terms k = -terms..terms). */
export const circles = (terms: number) => 2 * terms + 1;
