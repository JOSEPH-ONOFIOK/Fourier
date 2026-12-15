// POST /api/piece — the one true equation for an NFT, made the same way for everyone.
// Body: { chainId, collection, tokenId, minter }.
// 1. reads the token on its chain: the minter must own it right now
// 2. fetches its metadata and image (public addresses only, size-capped)
// 3. decodes the image with lib/image.ts and runs the mint recipe (lib/makePiece.ts)
// 4. returns the equation bytes exactly as the contract stores them, plus hashes to audit them
// Not done yet: the signature the contract checks (keccak256 + EIP-712 need the viem package), and
// rate limiting. Until then this is a preview of the mint answer, not a mint permit.
import { exactPixels } from "@/lib/image";
import { makePiece } from "@/lib/makePiece";
import { equationBytes } from "@/lib/equationCode";
import { PIECE } from "@/lib/piece";
import { readArt, readOwner, TokenError, CHAINS } from "@/lib/token";

export const maxDuration = 30;

const hex = (b: Uint8Array) => "0x" + Buffer.from(b).toString("hex");
const sha256 = async (b: Uint8Array) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", b as BufferSource)));
const isAddress = (s: unknown): s is string => typeof s === "string" && /^0x[0-9a-fA-F]{40}$/.test(s);
const fail = (message: string, status = 400) => Response.json({ error: message }, { status });

export async function POST(req: Request) {
  let body: { chainId?: unknown; collection?: unknown; tokenId?: unknown; minter?: unknown };
  try { body = await req.json(); } catch { return fail("send JSON: { chainId, collection, tokenId, minter }"); }
  const chainId = Number(body.chainId);
  if (!CHAINS[chainId]) return fail(`chainId must be one of ${Object.keys(CHAINS).join(", ")}`);
  if (!isAddress(body.collection) || !isAddress(body.minter)) return fail("collection and minter must be 0x addresses");
  if (typeof body.tokenId !== "string" || !/^\d{1,78}$/.test(body.tokenId)) return fail("tokenId must be a whole number, as a string");

  const t0 = Date.now();
  try {
    const tokenId = BigInt(body.tokenId);
    const owner = await readOwner(chainId, body.collection, tokenId); // first: strangers can't make us fetch anything
    if (owner.toLowerCase() !== body.minter.toLowerCase()) return fail("that wallet doesn't own this NFT", 403);
    const token = await readArt(chainId, body.collection, tokenId);
    const px = await exactPixels(token.imageBytes);
    if (!px) return fail("only PNG images can be minted for now (JPEG, GIF, WebP and SVG are coming)", 415);
    const piece = makePiece(px);
    const equation = equationBytes(piece.spec, PIECE.terms);
    return Response.json({
      chainId, collection: body.collection, tokenId: body.tokenId, owner,
      tokenURI: token.tokenURI, image: token.image,
      imageSha256: await sha256(token.imageBytes), // pins the exact source file
      recipe: { ...PIECE, decoder: "lib/image.ts v1" },
      equation: hex(equation), // float32 scale + int16 re/im pairs, k = -terms..terms
      equationSha256: await sha256(equation),
      bytes: equation.length,
      signature: null, // pending: EIP-712 signature by the mint signer
      ms: Date.now() - t0,
    });
  } catch (e) {
    if (e instanceof TokenError) return fail(e.message, e.status);
    if (e instanceof Error && e.name === "TimeoutError") return fail("the chain or the image host took too long", 504);
    console.error("piece failed", e);
    return fail("couldn't make this piece", 500);
  }
}
