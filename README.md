# Fourier Line Art

**Your PFP, as one equation.** Any NFT image becomes one continuous line, and that line becomes one
Fourier series, z(t) = Σ cₖ·e^(ikt). The NFT stores the coefficients on chain (Robinhood Chain) and the
contract draws the art from them; spinning circles (epicycles) redraw it for the shareable video.

- `web/`: the website (Next.js + three.js). Story, studio (NFT → line → equation, fully in the browser),
  styles (risograph, palettes, morph, print) and mint. `cd web && npm install && npm run dev`.
- Python prototype (below): the original pipeline, epicycle video and colour styles.
- Example art: made-up characters from `scripts/make_example_nfts.py`, in `art/examples/`, until this collection's art is ready.

## Setup
```
pip install numpy scipy opencv-python scikit-image skia-python
gcc -O3 -o tsp tsp.c -lm        # on Windows: gcc -O3 -o tsp.exe tsp.c -lm  (MinGW)
```
You also need ffmpeg on your PATH to make the video.
Drawing uses skia-python through `skcairo.py` (a small Cairo-style adapter), which installs as a
prebuilt wheel on macOS, Windows and Linux: no system Cairo library needed.

## Run
```
python oneline.py [photo.jpg]   # one-line drawing + equation (no argument = test portrait)
python animate.py               # epicycle drawing video (run oneline.py first)
python color.py [photo.jpg]     # three colour styles
```
Everything is written to `out/`.
