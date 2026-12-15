# Example art

Our own collections, used as example NFTs on the site until this collection's art is ready.

- hero.png    — Mochi (Bibbles), mochi-2: halo, swirl eyes
- partner.png — Mochi (Bibbles), mochi-4: brown cap, big eyes (morph partner)
- test-a.png  — Nōmi "Shift" (studio test NFT, resized to 1024)
- test-b.png  — Nōmi "Tired"
- test-c.png  — Nōmi "Shades"

Rebuild the site assets after changing these:
    .venv/bin/python -I scripts/to_rgba.py art/examples/hero.png art/examples/partner.png
    cd web && npx tsx ../scripts/build_nft_assets.ts ../art/examples/hero.rgba ../art/examples/partner.rgba
