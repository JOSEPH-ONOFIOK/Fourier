"""Epicycle animation: rotating circles (Fourier terms) draw the one-line portrait."""
import numpy as np, skcairo as cairo, subprocess
F = np.load("out/fourier.npy"); k = F[:, 0].astype(int); C = F[:, 1] + 1j*F[:, 2]
NT = 3000; keep = np.abs(k) <= NT; k, C = k[keep], C[keep]
c0 = C[k == 0][0]; sel = k != 0; k, C = k[sel], C[sel]
o = np.argsort(-np.abs(C)); k, C = k[o], C[o]           # biggest circles first
SZ, S = 1080, 512; sc = SZ/S*0.82; off = np.array([SZ*0.09, SZ*0.05])
FPS, DRAW, HOLD = 30, 16, 3
nf = FPS*DRAW; steps = 16384
bnd = np.linspace(0, steps, nf+1).astype(int)          # frame boundaries cover every sample
tt = np.arange(steps)/steps
# full path (exact sum) via chunks
path = np.empty(steps, complex)
for a in range(0, steps, 1024):
    path[a:a+1024] = c0 + (C[None]*np.exp(2j*np.pi*k[None]*tt[a:a+1024, None])).sum(1)
P = lambda z: (off[0] + z.real*sc, off[1] + z.imag*sc)
SHOW = 250                                                # circles drawn
BG, INK, RING = (0.96, 0.94, 0.90), (0.08, 0.08, 0.10), (0.80, 0.33, 0.12)

trail = cairo.ImageSurface(cairo.FORMAT_RGB24, SZ, SZ); tc = cairo.Context(trail)
tc.set_source_rgb(*BG); tc.paint(); tc.set_source_rgba(*INK, 0.95); tc.set_line_width(1.1)
tc.set_line_join(cairo.LINE_JOIN_ROUND)
ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra",
    "-s", f"{SZ}x{SZ}", "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "veryfast",
    "-crf", "20", "-pix_fmt", "yuv420p", "out/epicycles.mp4"], stdin=subprocess.PIPE)
frame = cairo.ImageSurface(cairo.FORMAT_ARGB32, SZ, SZ); fc = cairo.Context(frame)

import platform
SERIF, MONO = ("Georgia", "Menlo") if platform.system() == "Darwin" else ("DejaVu Serif", "DejaVu Sans Mono")

def caption(c, txt2):
    c.select_font_face(SERIF, cairo.FONT_SLANT_ITALIC); c.set_font_size(30)
    c.set_source_rgba(*INK, 0.9); c.move_to(60, SZ-62)
    c.show_text("z(t) = Σ c"); c.set_font_size(19); c.rel_move_to(1, 8); c.show_text("k")  # subscript k
    c.set_font_size(30); c.rel_move_to(0, -8); c.show_text(" · e^(i k t)")
    c.select_font_face(MONO); c.set_font_size(18); c.set_source_rgba(*RING, 0.9)
    c.move_to(60, SZ-30); c.show_text(txt2)

for f in range(nf + FPS*HOLD):
    i = min(f, nf-1)
    if f < nf:
        seg = path[np.r_[bnd[i]:bnd[i+1]+1] % steps]           # last frame closes the loop
        tc.move_to(*P(seg[0]))
        for z in seg[1:]: tc.line_to(*P(z))
        tc.stroke()
    fc.set_source_surface(trail); fc.paint()
    if f < nf:
        t = bnd[i+1] / steps
        pos = c0 + np.r_[0, np.cumsum(C[:SHOW]*np.exp(2j*np.pi*k[:SHOW]*t))]
        fc.set_line_width(1.0)
        for j in range(SHOW):
            r = abs(C[j])*sc
            if r < 0.6: break
            fc.set_source_rgba(*RING, max(0.10, 0.55 - j*0.004))
            fc.arc(*P(pos[j]), r, 0, 2*np.pi); fc.stroke()
        fc.set_source_rgba(*RING, 0.9); fc.set_line_width(1.4)
        tip = path[bnd[i+1] % steps]                           # arm ends at the pen
        fc.move_to(*P(pos[0]))
        for z in pos[1:]: fc.line_to(*P(z))
        fc.line_to(*P(tip))
        fc.stroke()
        fc.set_source_rgb(0.8, 0.2, 0.1); fc.arc(*P(tip), 3, 0, 2*np.pi); fc.fill()
    caption(fc, f"{NT} terms  ·  one continuous line  ·  t = {min(1, (i+1)/nf)*2:.2f}π")
    frame.flush(); ff.stdin.write(bytes(frame.get_data()))
ff.stdin.close(); ff.wait()
fc.set_source_surface(trail); fc.paint(); caption(fc, f"{NT} terms  ·  one continuous line"); frame.write_to_png("out/final_frame.png")
print("done")
