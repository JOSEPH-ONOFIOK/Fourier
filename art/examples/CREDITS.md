# Example art

Made-up characters drawn for this site by `scripts/make_example_nfts.py` (seeded traits: eyes, mouth,
headwear, ears, colours). They are not from any real collection. Swap in the collection's own art when it exists.

- hero.png    — seed 14: crown, star eyes, red hoodie
- partner.png — seed 15: sprout, round eyes (morph partner)
- test-a.png  — seed 6: beanie, spiral eyes (studio test NFT)
- test-b.png  — seed 7: headphones
- test-c.png  — seed 4: sprout, wink

Rebuild:
    .venv/bin/python -I scripts/make_example_nfts.py
    .venv/bin/python -I scripts/to_rgba.py art/examples/hero.png art/examples/partner.png
    cd web && npx tsx ../scripts/build_nft_assets.ts ../art/examples/hero.rgba ../art/examples/partner.rgba
