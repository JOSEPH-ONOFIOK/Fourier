// The mint permit: what the server signs and the contract checks (EIP-712 typed data).
// The contract recomputes keccak256(equation) from the bytes in the mint call and accepts the mint only
// with a valid permit from the mint signer, before the deadline, for a source NFT not used before.
// Shared by the server (signs), the mint page (sends) and the contract (verifies): keep them in step.

export const PERMIT_TYPES = {
  Piece: [
    { name: "minter", type: "address" }, // wallet that mints, and owns the source NFT right now
    { name: "sourceChainId", type: "uint256" }, // chain the source NFT lives on
    { name: "collection", type: "address" }, // source NFT contract
    { name: "tokenId", type: "uint256" }, // source NFT id
    { name: "equationHash", type: "bytes32" }, // keccak256 of the equation bytes (lib/equationCode.ts layout)
    { name: "deadline", type: "uint256" }, // unix seconds; the permit is void after this
  ],
} as const;

export const PERMIT_DOMAIN_NAME = "Fourier Line Art"; // PLACEHOLDER until the collection name is decided
export const PERMIT_DOMAIN_VERSION = "1";
export const MINT_CHAIN_ID = 4663; // Robinhood Chain: where the pieces are minted
export const PERMIT_TTL_SECONDS = 15 * 60;

export const permitDomain = (verifyingContract: `0x${string}`) => ({
  name: PERMIT_DOMAIN_NAME,
  version: PERMIT_DOMAIN_VERSION,
  chainId: MINT_CHAIN_ID,
  verifyingContract,
});
