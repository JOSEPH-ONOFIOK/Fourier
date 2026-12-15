// Server only: reads an NFT from its chain (owner, tokenURI), then its metadata and image.
// No wallet or keys here, only public JSON-RPC reads.
if (typeof window !== "undefined") throw new Error("lib/token.ts runs on the server only");

/** Chains whose NFTs can be turned into pieces. RPCs can be overridden with RPC_<chainId>. */
export const CHAINS: Record<number, { name: string; rpc: string }> = {
  4663: { name: "Robinhood Chain", rpc: process.env.RPC_4663 ?? "https://rpc.mainnet.chain.robinhood.com" },
  1: { name: "Ethereum", rpc: process.env.RPC_1 ?? "https://ethereum-rpc.publicnode.com" },
  8453: { name: "Base", rpc: process.env.RPC_8453 ?? "https://mainnet.base.org" },
};

// Tried in order. Public gateways rate-limit (ipfs.io and dweb.link answered 429 in testing), so set
// IPFS_GATEWAY to a dedicated gateway in production; the public ones stay as fallbacks.
const IPFS_GATEWAYS = [process.env.IPFS_GATEWAY, "https://ipfs.filebase.io/ipfs/", "https://gateway.pinata.cloud/ipfs/", "https://ipfs.io/ipfs/"]
  .filter((g): g is string => !!g);
const MAX_META = 256 * 1024; // bytes
const MAX_IMAGE = 8 * 1024 * 1024;
const TIMEOUT = 12_000; // ms

export class TokenError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

async function ethCall(chainId: number, to: string, data: string): Promise<string> {
  const chain = CHAINS[chainId];
  if (!chain) throw new TokenError(`chain ${chainId} is not supported`);
  const res = await fetch(chain.rpc, {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": "fourier-line-art/1" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to, data }, "latest"] }),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new TokenError(`${chain.name} RPC answered ${res.status}`, 502);
  const j = (await res.json()) as { result?: string; error?: { message: string } };
  if (j.error || !j.result || j.result === "0x") throw new TokenError("that token doesn't exist on this contract, or it isn't an ERC-721", 404);
  return j.result;
}

const word = (n: bigint) => n.toString(16).padStart(64, "0");

function abiString(hex: string): string {
  const b = Buffer.from(hex.slice(2), "hex");
  const off = Number(BigInt("0x" + b.subarray(0, 32).toString("hex")));
  const len = Number(BigInt("0x" + b.subarray(off, off + 32).toString("hex")));
  return b.subarray(off + 32, off + 32 + len).toString("utf8");
}

/** ipfs://, ar:// and https:// become fetchable https URLs (several, for IPFS); anything else is refused. */
function toHttps(uri: string): string[] {
  if (uri.startsWith("ipfs://")) return IPFS_GATEWAYS.map((g) => g + uri.slice(7).replace(/^ipfs\//, ""));
  if (uri.startsWith("ar://")) return ["https://arweave.net/" + uri.slice(5)];
  if (uri.startsWith("https://")) return [uri];
  throw new TokenError("the token points to a location we don't fetch (only ipfs://, ar:// and https://)");
}

/** Refuses obvious private and local addresses, so token metadata can't point the server at its own network. */
function assertPublicHost(url: URL) {
  const h = url.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) throw new TokenError("that address isn't public");
  const v4 = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127))
      throw new TokenError("that address isn't public");
  }
  if (h.startsWith("[")) throw new TokenError("IPv6 addresses aren't fetched");
}

/** Fetches a URI (data:, ipfs://, ar://, https://) with a size cap and a timeout. */
async function fetchBytes(uri: string, max: number): Promise<{ bytes: Uint8Array; type: string }> {
  if (uri.startsWith("data:")) {
    const m = uri.match(/^data:([^;,]*)(;base64)?,([\s\S]*)$/);
    if (!m) throw new TokenError("unreadable data: URI");
    const bytes = m[2] ? Buffer.from(m[3], "base64") : Buffer.from(decodeURIComponent(m[3]), "utf8");
    if (bytes.length > max) throw new TokenError("file too large", 413);
    return { bytes: new Uint8Array(bytes), type: m[1] || "text/plain" };
  }
  let last: unknown = null;
  for (const href of toHttps(uri)) {
    try { return await fetchHttps(href, max); }
    catch (e) { last = e; if (e instanceof TokenError && e.status === 413) throw e; } // too large: no point trying elsewhere
  }
  throw last instanceof TokenError ? last : new TokenError("couldn't fetch the file", 502);
}

/** One https fetch: public hosts only, up to 3 redirects (each re-checked), size-capped, with a timeout. */
async function fetchHttps(href: string, max: number): Promise<{ bytes: Uint8Array; type: string }> {
  let url = new URL(href), res: Response | null = null;
  for (let hop = 0; hop <= 3; hop++) {
    if (url.protocol !== "https:") throw new TokenError("only https is fetched");
    assertPublicHost(url);
    res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(TIMEOUT) });
    const to = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && to) { await res.body?.cancel(); url = new URL(to, url); continue; }
    break;
  }
  if (!res || !res.ok || !res.body) throw new TokenError(`couldn't fetch ${url.hostname} (${res?.status})`, 502);
  const reader = res.body.getReader(), parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > max) { await reader.cancel(); throw new TokenError("file too large", 413); }
    parts.push(value);
  }
  const bytes = new Uint8Array(total);
  let o = 0; for (const p of parts) { bytes.set(p, o); o += p.length; }
  return { bytes, type: res.headers.get("content-type") ?? "" };
}

/** Current owner of an ERC-721 token, read straight from its chain. Checked before anything is fetched. */
export async function readOwner(chainId: number, collection: string, tokenId: bigint): Promise<string> {
  return "0x" + (await ethCall(chainId, collection, "0x6352211e" + word(tokenId))).slice(-40); // ownerOf(uint256)
}

export type TokenArt = { tokenURI: string; image: string; imageBytes: Uint8Array };

/** The token's metadata and image bytes. */
export async function readArt(chainId: number, collection: string, tokenId: bigint): Promise<TokenArt> {
  const tokenURI = abiString(await ethCall(chainId, collection, "0xc87b56dd" + word(tokenId))); // tokenURI(uint256)
  const meta = await fetchBytes(tokenURI, MAX_META);
  let json: { image?: string; image_url?: string };
  try { json = JSON.parse(Buffer.from(meta.bytes).toString("utf8")); } catch { throw new TokenError("the token's metadata isn't JSON"); }
  const image = json.image ?? json.image_url;
  if (!image) throw new TokenError("the token's metadata has no image");
  const { bytes } = await fetchBytes(image, MAX_IMAGE);
  return { tokenURI, image, imageBytes: bytes };
}
