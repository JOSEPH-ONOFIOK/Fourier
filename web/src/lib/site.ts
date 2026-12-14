// Project settings. Name and handle are placeholders until decided (see the brief).
export const site = {
  name: "Fourier Line Art", // PLACEHOLDER: collection name not decided
  handle: "", // PLACEHOLDER: X handle not decided
  chain: "Robinhood Chain", // decided 2026-12-14
  supply: 10_000, // decided 2026-12-14
  priceUsd: 0.5,
  perWallet: "1–3", // exact cap not decided
  reveal: [
    { at: "Mint", terms: 8 },
    { at: "25% sold", terms: 60 },
    { at: "50% sold", terms: 400 },
    { at: "Sell-out", terms: 3000 },
  ],
  revealFallbackHours: 72,
};
