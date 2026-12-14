"""Three colour treatments for the one-line portrait.
A) photo colours: the line picks up the photo's colour wherever it passes
B) gradient grade: colour changes along the line's journey (t = 0 -> 2pi)
C) risograph: three separate one-line equations (cyan, magenta, yellow ink) overprinted"""
import os, platform
TSP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tsp.exe" if platform.system()=="Windows" else "tsp")
import sys, subprocess, numpy as np, cv2, skcairo as cairo
from scipy.spatial import cKDTree
from skimage import data
OUT = "out"; os.makedirs(OUT, exist_ok=True); S = 512; rng = np.random.default_rng(7)

if len(sys.argv) > 1:
    img = cv2.imread(sys.argv[1])
    if img is None: sys.exit(f"could not read image: {sys.argv[1]}")
else:
    img = cv2.cvtColor(data.astronaut(), cv2.COLOR_RGB2BGR)[0:380, 30:410]
h, w = img.shape[:2]; m = min(h, w)
img = img[(h-m)//2:(h-m)//2+m, (w-m)//2:(w-m)//2+m]
img = cv2.resize(img, (S, S), interpolation=cv2.INTER_AREA)
hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV); hsv[..., 1] = np.clip(hsv[..., 1]*1.35, 0, 255)
rgb = cv2.cvtColor(cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR), cv2.COLOR_BGR2RGB) / 255.0
gray = cv2.GaussianBlur(cv2.createCLAHE(2.0, (8, 8)).apply(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)), (5, 5), 0)

def one_line(dens, n, tag):
    p = dens.ravel()/dens.sum(); idx = rng.choice(S*S, n, p=p)
    pts = np.c_[idx % S, idx//S].astype(float) + rng.random((n, 2))
    yy, xx = np.mgrid[0:S, 0:S]; pix = np.c_[xx.ravel(), yy.ravel()] + 0.5; w = dens.ravel()
    for _ in range(25):
        _, lab = cKDTree(pts).query(pix); W = np.bincount(lab, w, n) + 1e-12
        pts = np.c_[np.bincount(lab, w*pix[:, 0], n)/W, np.bincount(lab, w*pix[:, 1], n)/W]
    f = f"{OUT}/pts_{tag}.txt"
    with open(f, "w") as fh: fh.write(f"{n}\n"); np.savetxt(fh, pts, fmt="%.3f")
    subprocess.run([TSP, f, f"{OUT}/tour_{tag}.txt"], check=True, capture_output=True)
    path = pts[np.loadtxt(f"{OUT}/tour_{tag}.txt", dtype=int)]
    return np.vstack([path, path[:1]])

def canvas(bg, size=1600):
    s = cairo.ImageSurface(cairo.FORMAT_RGB24, size, size); c = cairo.Context(s)
    c.set_source_rgb(*bg); c.paint(); c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_join(cairo.LINE_JOIN_ROUND)
    return s, c, size/S*0.9, size*0.05

def stroke_coloured(c, path, cols, sc, off, lw):
    c.set_line_width(lw)
    for i in range(len(path)-1):
        c.set_source_rgb(*cols[i]); c.move_to(off+path[i, 0]*sc, off+path[i, 1]*sc)
        c.line_to(off+path[i+1, 0]*sc, off+path[i+1, 1]*sc); c.stroke()

# main line (same density recipe as the mono version)
edges = cv2.Canny(gray, 60, 140)/255.0
dens = (1-gray/255.0)**2.4 + 0.002 + 0.3*cv2.GaussianBlur(edges, (5, 5), 0)
path = one_line(dens, 16000, "main")

# A) photo colours on near-black: invert density so bright areas get more line
densA = (gray/255.0)**1.8 + 0.01 + 0.3*cv2.GaussianBlur(edges, (5, 5), 0)
pathA = one_line(densA, 16000, "A")
ij = np.clip(pathA.astype(int), 0, S-1); colA = rgb[ij[:, 1], ij[:, 0]]
colA = np.clip(colA*1.15 + 0.06, 0, 1)
s, c, sc, off = canvas((0.04, 0.04, 0.05)); stroke_coloured(c, pathA, colA, sc, off, 1.6)
s.write_to_png(f"{OUT}/color_A_photo_colours.png")

# B) gradient along the line's journey
stops = np.array([[0.13, 0.11, 0.38], [0.55, 0.13, 0.52], [0.93, 0.33, 0.27], [0.98, 0.72, 0.25]])
tt = np.linspace(0, 1, len(path)); seg = np.clip(tt*(len(stops)-1), 0, len(stops)-1-1e-9)
lo = seg.astype(int); fr = (seg-lo)[:, None]; colB = stops[lo]*(1-fr) + stops[lo+1]*fr
s, c, sc, off = canvas((0.97, 0.95, 0.91)); stroke_coloured(c, path, colB, sc, off, 1.25)
s.write_to_png(f"{OUT}/color_B_gradient.png")

# C) risograph CMY: one line per ink, multiplied
lin = rgb**1.1
inks = {"C": (1 - lin[..., 0], (0.0, 0.62, 0.80)),
        "M": (1 - lin[..., 1], (0.92, 0.20, 0.55)),
        "Y": (1 - lin[..., 2], (0.98, 0.82, 0.10))}
s, c, sc, off = canvas((0.97, 0.95, 0.91)); c.set_operator(cairo.OPERATOR_MULTIPLY)
jit = {"C": (0, 0), "M": (2.0, -1.5), "Y": (-1.5, 2.0)}             # slight misregistration
for tag, (d, col) in inks.items():
    d = cv2.GaussianBlur(d.astype(np.float32), (5, 5), 0)**2.0 + 0.002
    p = one_line(d, 9000, tag)
    c.set_source_rgb(*col); c.set_line_width(1.3)
    c.move_to(off+(p[0, 0])*sc+jit[tag][0], off+p[0, 1]*sc+jit[tag][1])
    for x, y in p[1:]: c.line_to(off+x*sc+jit[tag][0], off+y*sc+jit[tag][1])
    c.stroke()
s.write_to_png(f"{OUT}/color_C_risograph_3_equations.png")
print("ok")
