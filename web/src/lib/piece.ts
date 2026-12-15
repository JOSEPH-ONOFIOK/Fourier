// The recipe for a minted piece (decided 2026-12-15). The Studio preview, the site's example art and the
// mint server all use these numbers, so a preview is the same size as what gets minted.
// 2,000 dots is where a face still reads (eyes, mouth); 800 terms redraw that line within ~8% of the
// gap between dots; stored as int16 pairs that is 6.4 KB a piece. See scripts/build_nft_assets.ts.
export const PIECE = {
  dots: 2000, // stipple points, so one line through 2,000 dots
  terms: 800, // |k| <= 800, so 1,601 circles
  lloyd: 25, // Lloyd relaxation passes in the stipple
  seed: 7, // stipple random seed
} as const;

/** Number of circles (terms k = -terms..terms). */
export const circles = (terms: number) => 2 * terms + 1;
