# Fourier Line Art — handoff notes

## The idea
An NFT/art project that turns any image (a photo or a holder's PFP) into **one continuous line**,
then writes that line as **one equation** (a Fourier series, z(t) = Σ cₖ·e^(ikt)).
The NFT stores the equation's coefficients. Anyone can redraw the picture from them.
A video of rotating circles ("epicycles") drawing the picture is the shareable piece.
This replaces an earlier approach that used SkiaSharp to redraw internet images in styles
like halftone, cross-stitch, stipple and flow-field streamlines.

## Pipeline (oneline.py)
1. Load the image, crop to a square, CLAHE contrast, light blur, grayscale.
2. Density map = darkness^2.4 + a small Canny edge boost.
3. Weighted Voronoi stippling: 16,000 points, 25 Lloyd iterations (scipy cKDTree).
4. One continuous line = TSP tour through the points (tsp.c: nearest neighbour + 2-opt with
   neighbour lists, both successor and predecessor moves).
5. Resample the line evenly to 16,384 samples → FFT → keep |k| ≤ 3000 terms.
6. Outputs: out/1_one_line.png, out/2_fourier_*_terms.png, out/equation.json, out/fourier.npy

## animate.py
Epicycle video (1080x1080, 30 fps, 16 s draw + 3 s hold). Draws the 250 largest circles,
cream background, dark ink, orange circles, equation caption. Output: out/epicycles.mp4

## color.py (three colour styles)
- A, photo colours: the line takes the photo's colour wherever it passes; black background;
  density uses brightness (bright = more line).
- B, gradient: colour changes along the line's journey (navy → purple → coral → gold).
- C, risograph: three separate one-line tours (cyan, magenta, yellow), multiply-blended with
  slight misregistration. The face reads best here. Story: "3 equations, 1 face".

## Decisions and open issues
- Current preference: C as the signature style, B for the videos. User likes A.
- **A must be fixed before use**: brightness-based density makes dark skin tones and dark photos
  come out faint. Plan: base density on edges/local contrast, auto-balance exposure per photo,
  boost saturation and add a neon glow.
- Drawing goes through skcairo.py (Cairo-style API on skia-python); Homebrew Cairo would not build on this Mac.
- tsp.c now alternates 2-opt with Or-opt; the stray long line in B is gone.
- Test photo: NASA astronaut (skimage.data.astronaut, public domain). Don't redraw random
  internet images; use own photos, public-domain images, or holders' own NFTs.

## Hype features (all five wanted)
1. Collective reveal tied to mint progress: everyone mints at 8 terms; 25% sold → 60 terms,
   50% → 400, sell-out → 3000; full reveal 72 h after mint opens regardless. Full equation is stored
   at mint; the render contract only caps how many terms it draws.
2. Oscilloscope audio: the line played as stereo (x = left, y = right) draws the face on a scope.
3. Blending: average two holders' coefficients for morph videos / fusion mints.
4. Equation as shareable text code that the viewer decodes and draws.
5. At sell-out, one line through every holder's face as a single equation.

## Holder flow (planned)
Connect wallet → pick an owned NFT (verify ownership on chain) or upload a photo → run the pipeline
(ideally ported to JS so it runs in the browser) → preview line, equation and video → mint.
On chain, store about 400–800 quantised coefficients; a render contract outputs the SVG.
Uploads need an NSFW filter. The "only NFTs you own" mode is the simplest launch.

## Next steps
1. Fix style A (fair to every skin tone, neon glow).
2. Colour version of the epicycle video.
3. In-browser JS port: upload → preview → video, no server.
4. Coefficient quantisation + an on-chain SVG renderer.

## Website (web/)
Next.js 16 app. `cd web && npm run dev`. One page: Apple-style pinned scroll story in three.js (components/ScrollStory.tsx: photo → dots → line → 3D ring stack → equation → reveal, from public/astronaut-line.bin = out/tour order; hero astronaut equation,
from public/astronaut.json made by scripts/export_web_assets.py), mint-progress reveal strip, studio
(photo → line → equation fully in the browser via src/lib/pipeline.worker.ts, a TS port of
oneline.py + tsp.c with CLAHE; ~1 s for 16k dots), sound (lib/sound.ts), equation links (#eq=, 401
terms, fixed-point int16 in lib/equationCode.ts), PNG/SVG export, mint panel (placeholders in lib/site.ts).
Not built yet: wallet/NFT picker, MP4 export, server (proxy, ownership, signer), contracts.

### Look (changed 2026-12-14)
Dark ground (#0e0d12) with cream text; the user disliked the cream "white" page and the symmetrical
spirograph rosettes / graph-paper grid. Theme tokens in globals.css: `paper` = page (dark), `ink` = text (cream).
Background (AmbientBackground.tsx) = strands cut from the real astronaut tour that write, hold and erase
in 3D; no symmetrical shapes. Every palette sits on a dark ground ("Ink" is now "Chalk"); risograph uses
screen blending; the print mockup is white pen on black paper. MathBot drops real coefficient lines down the page.

### NFT art + pages (2026-12-14)
- All site art comes from NFT images, not photos. Example art = made-up characters drawn by
  scripts/make_example_nfts.py (seeded traits, flat backgrounds) into art/examples/. Never use a real collection's
  art as example art, not even the user's own (they were samples only); Plumps in ~/Downloads are not theirs. Rebuild:
  `.venv/bin/python -I scripts/make_example_nfts.py && .venv/bin/python -I scripts/to_rgba.py art/examples/hero.png art/examples/partner.png`
  then `cd web && npx tsx ../scripts/build_nft_assets.ts ../art/examples/hero.rgba ../art/examples/partner.rgba`
- Drawn NFT art on a flat background uses lib/pipeline.ts artMap (outlines/eyes densest, fills sparse);
  photos and busy backgrounds keep inkMap. densityFor() picks. 'Original' palette = line in the NFT's own colours.
  → public/hero.json, hero-line.bin, riso-c/m/y.bin, morph.json. Swap in the collection's own art the same way.
  (scripts/export_web_assets.py is the old photo route and is no longer used.)
- Flat NFT backgrounds are masked (lib/pipeline.ts maskFlatBackground + dropMasked), in the studio too,
  so the whole line goes to the character.
- Morph: 3,000 dots of A are paired with dots of B (scripts/match_dots.py, scipy assignment), one tour runs through the
  pairs' midpoints and both lines share one clock, so a plain term-by-term blend at |k| <= 1500 slides each dot across.
- Piece size DECIDED 2026-12-15: 3,000 dots / |k| <= 1,000 (2,001 terms), int16 + float32 scale = 8 KB a piece,
  ~1.8M gas (web/src/lib/piece.ts; Studio worker, build script, equation links "f2", the reveal and copy all read it).
  Same size on every device (the equation is what's minted). Tests: <2,000 dots the face stops reading; 1,000 terms
  redraw a 3,000-dot line within ~11% of dot spacing. Reveal is now 8 -> 60 -> 400 -> 1,000.
  Stipple skips masked background pixels and Grid.nearest has no callbacks: Studio ~0.8 s for a piece (was 3.1 s). Tours use bestTour (tries K = 10/16/24/32, keeps the one with the shortest longest jump).
- Canonical equation (2026-12-15 test): the pipeline is bit-identical in V8 (Node, Chrome) and JavaScriptCore on
  the same pixels, but any pixel change (even 1 shade) or a different resize/decoder gives a different equation.
  Fixed 2026-12-15: lib/image.ts is our own PNG decoder + area-average resize (tested exact vs Pillow on 9 PNG
  kinds), used by the Studio, the build script and the server, so a PNG preview == the mint (same equation hash in
  Chrome and on the server). JPEG too, via jpeg-js (same hash in Chrome and Node, baseline + progressive). GIF/WebP/SVG
  still use the browser in the Studio ("close preview" note) and the server refuses them (415).
  lib/makePiece.ts = the one recipe call.
- POST /api/piece {chainId, collection, tokenId, minter}: ownerOf check first, then tokenURI -> metadata -> image
  (lib/token.ts: ipfs/ar/https/data only, public hosts only, re-checked redirects, size caps, IPFS gateway fallback;
  set IPFS_GATEWAY to a dedicated gateway in prod), then the equation bytes (8,008 B), keccak256 equationHash and an
  EIP-712 mint permit (lib/permit.ts: minter, sourceChainId, collection, tokenId, equationHash, deadline 15 min;
  domain chainId 4663) signed with MINT_SIGNER_KEY for MINT_CONTRACT (see web/.env.example; unset = no permit).
  Tested: signature recovers the signer; a changed equation byte or another minter fails.
  NOT done: rate limiting, the contract (must check permit, keccak(equation), one mint per source NFT, gas cap).
- Pages: / (story + draw toy), /studio, /styles (riso, palettes, morph, print), /mint. Layout holds the
  background, MathBot, footer and SiteNav: the links sit on one pen line and an epicycle rides it to the active page.

