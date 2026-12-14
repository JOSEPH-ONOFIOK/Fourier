"""PNG -> 512x512 raw RGBA (same name, .rgba) for scripts/build_nft_assets.ts. Pixel art is scaled with
nearest-neighbour so its pixels stay square."""
import sys, cv2, numpy as np

for f in sys.argv[1:]:
    img = cv2.imread(f, cv2.IMREAD_UNCHANGED)
    if img is None:
        sys.exit(f"cannot read {f}")
    if img.shape[2] == 3:
        img = cv2.cvtColor(img, cv2.COLOR_BGR2BGRA)
    h, w = img.shape[:2]; s = min(h, w)
    img = img[(h - s) // 2:(h + s) // 2, (w - s) // 2:(w + s) // 2]
    img = cv2.resize(img, (512, 512), interpolation=cv2.INTER_NEAREST)
    cv2.cvtColor(img, cv2.COLOR_BGRA2RGBA).astype(np.uint8).tofile(f.rsplit(".", 1)[0] + ".rgba")
    print("ok", f)
