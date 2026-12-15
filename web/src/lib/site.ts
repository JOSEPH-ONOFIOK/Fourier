import { PIECE } from "./piece";

// Project settings. Name and handle are placeholders until decided (see the brief).
export const site = {
  name: "Fourier Line Art", // PLACEHOLDER: collection name not decided
  handle: "", // PLACEHOLDER: X handle not decided
  chain: "Robinhood Chain", // decided 2026-12-14
  supply: 10_000, // decided 2026-12-14
  priceUsd: 0.5,
  perWallet: "1–3", // exact cap not decided
  reveal: [
    { at: "Mint", pct: 0, terms: 8 },
    { at: "25% sold", pct: 25, terms: 60 },
    { at: "50% sold", pct: 50, terms: 400 },
    { at: "Sell-out", pct: 100, terms: PIECE.terms }, // the full piece
  ],
  revealFallbackHours: 72,
};
