"""Photo -> weighted stipple -> one continuous line (TSP) -> Fourier series.
usage: python3 oneline.py [image_path] ; with no path uses NASA astronaut (public domain)."""
import os, platform
TSP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tsp.exe" if platform.system()=="Windows" else "tsp")
import sys, json, subprocess, numpy as np, cv2, skcairo as cairo
from scipy.spatial import cKDTree
from skimage import data

OUT = "out"; os.makedirs(OUT, exist_ok=True)
S = 512                      # working resolution
NPTS = 16000                  # stipple points = detail level
rng = np.random.default_rng(7)

# ---- 1. load + tone -------------------------------------------------------
if len(sys.argv) > 1:
    img = cv2.imread(sys.argv[1])
    if img is None: sys.exit(f"could not read image: {sys.argv[1]}")
else:
    img = cv2.cvtColor(data.astronaut(), cv2.COLOR_RGB2BGR)[0:380, 30:410]
h, w = img.shape[:2]; m = min(h, w)
img = img[(h-m)//2:(h-m)//2+m, (w-m)//2:(w-m)//2+m]
g = cv2.cvtColor(cv2.resize(img, (S, S), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
g = cv2.createCLAHE(2.0, (8, 8)).apply(g)
g = cv2.GaussianBlur(g, (5, 5), 0)
dens = (1 - g / 255.0) ** 2.4 + 0.002       # darkness = ink density
edges = cv2.Canny(cv2.GaussianBlur(g, (3, 3), 0), 60, 140) / 255.0
dens = dens + 0.3 * cv2.GaussianBlur(edges, (5, 5), 0)

# ---- 2. weighted Voronoi stippling (Lloyd relaxation) ---------------------
p = dens.ravel() / dens.sum()
idx = rng.choice(S*S, NPTS, p=p)
pts = np.c_[idx % S, idx // S].astype(float) + rng.random((NPTS, 2))
yy, xx = np.mgrid[0:S, 0:S]; pix = np.c_[xx.ravel(), yy.ravel()] + 0.5; wgt = dens.ravel()
for it in range(25):
    _, lab = cKDTree(pts).query(pix)
    W = np.bincount(lab, wgt, NPTS) + 1e-12
    pts = np.c_[np.bincount(lab, wgt*pix[:, 0], NPTS)/W, np.bincount(lab, wgt*pix[:, 1], NPTS)/W]

# ---- 3. one continuous line (TSP in C) ------------------------------------
with open(f"{OUT}/pts.txt", "w") as f:
    f.write(f"{NPTS}\n"); np.savetxt(f, pts, fmt="%.3f")
subprocess.run([TSP, f"{OUT}/pts.txt", f"{OUT}/tour.txt"], check=True)
path = pts[np.loadtxt(f"{OUT}/tour.txt", dtype=int)]
path = np.vstack([path, path[:1]])

def draw(poly_list, fname, lw=1.15, bg=(0.96, 0.94, 0.90), ink=(0.08, 0.08, 0.10), size=1600):
    surf = cairo.ImageSurface(cairo.FORMAT_RGB24, size, size); c = cairo.Context(surf)
    c.set_source_rgb(*bg); c.paint(); sc = size / S * 0.9; off = size * 0.05
    c.set_source_rgb(*ink); c.set_line_width(lw); c.set_line_join(cairo.LINE_JOIN_ROUND)
    for poly in poly_list:
        c.move_to(off + poly[0, 0]*sc, off + poly[0, 1]*sc)
        for x, y in poly[1:]: c.line_to(off + x*sc, off + y*sc)
        c.stroke()
    surf.write_to_png(fname)

draw([path], f"{OUT}/1_one_line.png")

# ---- 4. Fourier series of the line ---------------------------------------
seg = np.hypot(*np.diff(path, axis=0).T); s = np.r_[0, np.cumsum(seg)]
M = 16384; t = np.linspace(0, s[-1], M, endpoint=False)
z = np.interp(t, s, path[:, 0]) + 1j*np.interp(t, s, path[:, 1])
C = np.fft.fft(z) / M; k = np.fft.fftfreq(M, 1/M).astype(int)

def recon(N, samples=M):
    keep = np.abs(k) <= N; tt = np.arange(samples)/samples
    zz = (C[keep][None, :] * np.exp(2j*np.pi*k[keep][None, :]*tt[:, None])).sum(1) if samples <= 4096 else \
         np.fft.ifft(np.where(keep, C, 0)*M)
    return np.c_[zz.real, zz.imag]

for N in (8, 60, 400, 3000):
    r = recon(N); draw([np.vstack([r, r[:1]])], f"{OUT}/2_fourier_{N:04d}_terms.png")

# equation export: top coefficients + full set for on-chain/JS renderers
order = np.argsort(-np.abs(C)); top = order[:6]
terms = " + ".join(f"({C[i].real:.1f}{C[i].imag:+.1f}i)·e^({k[i]}·it)" for i in top)
json.dump({"N": 3000, "formula": "z(t) = sum_k c_k * e^(i*k*t), t in [0, 2pi)",
           "first_terms": terms,
           "coeffs": [[int(k[i]), round(float(C[i].real), 3), round(float(C[i].imag), 3)]
                      for i in np.where(np.abs(k) <= 3000)[0]]},
          open(f"{OUT}/equation.json", "w"))
np.save(f"{OUT}/fourier.npy", np.c_[k, C.real, C.imag])
print("top terms:", terms)
print("line length px:", int(s[-1]))
