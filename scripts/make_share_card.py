"""Share card for X and link previews (1200x630): the hero NFT's one line + the pitch."""
import json, numpy as np, skia
d = json.load(open("web/public/hero.json")); M = 16384
C = np.zeros(M, complex)
for k, a, b in d["terms"]: C[k % M] = a + 1j * b
z = np.fft.ifft(C) * M
W, H = 1200, 630
surf = skia.Surface(W, H); c = surf.getCanvas()
c.clear(skia.Color(14, 13, 18))
stops = np.array([[96, 84, 222], [176, 60, 168], [237, 84, 69], [250, 184, 64]])
S, ox, oy = 540 / 512, 620, 45
p = skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=1.25, StrokeJoin=skia.Paint.kRound_Join, StrokeCap=skia.Paint.kRound_Cap)
# the line wears the NFT's own colours (the Original palette), lifted a little for the dark ground
import cv2
px = cv2.cvtColor(cv2.imread("web/public/hero.png"), cv2.COLOR_BGR2RGB).astype(float)
CH = 6
def lift(r, g, b):  # same as liftForDark in web/src/lib/draw.ts
    L = 0.299 * r + 0.587 * g + 0.114 * b; t = (140 - L) / 140 * 0.7 if L < 140 else 0
    return [min(255, round((v * 1.1 + 14) * (1 - t) + c * t)) for v, c in ((r, 237), (g, 230), (b, 216))]
for a in range(0, M, CH):
    q = z[(a + CH // 2) % M]
    col = lift(*px[min(511, max(0, int(q.imag))), min(511, max(0, int(q.real)))])
    p.setColor(skia.Color(*[int(v) for v in col]))
    path = skia.Path(); seg = z[a:a + CH + 1] if a + CH < M else np.r_[z[a:], z[:1]]
    path.moveTo(ox + seg[0].real * S, oy + seg[0].imag * S)
    for q in seg[1:]: path.lineTo(ox + q.real * S, oy + q.imag * S)
    c.drawPath(path, p)
ink = skia.Paint(AntiAlias=True, Color=skia.Color(237, 230, 216)); ring = skia.Paint(AntiAlias=True, Color=skia.Color(232, 105, 46))
serif = skia.Typeface("Georgia", skia.FontStyle.Normal()); serif_i = skia.Typeface("Georgia", skia.FontStyle.Italic())
mono = skia.Typeface("Menlo")
c.drawString("ONE LINE · ONE EQUATION · EVERY PIECE", 64, 150, skia.Font(mono, 15), skia.Paint(AntiAlias=True, Color=skia.Color(237, 230, 216, 150)))
c.drawString("Your PFP,", 60, 250, skia.Font(serif, 84), ink)
c.drawString("as one", 60, 345, skia.Font(serif, 84), ink)
c.drawString("equation.", 60, 440, skia.Font(serif_i, 84), ring)
c.drawString("z(t) = Σ c", 64, 530, skia.Font(serif_i, 34), ink)
w = skia.Font(serif_i, 34).measureText("z(t) = Σ c")
c.drawString("k", 64 + w + 1, 540, skia.Font(serif_i, 22), ink)
c.drawString(" e", 64 + w + 12, 530, skia.Font(serif_i, 34), ink)
w2 = skia.Font(serif_i, 34).measureText(" e")
c.drawString("ikt", 64 + w + 12 + w2, 514, skia.Font(serif_i, 22), ink)
surf.makeImageSnapshot().save("web/src/app/opengraph-image.png", skia.kPNG)
surf.makeImageSnapshot().save("web/src/app/twitter-image.png", skia.kPNG)
open("web/src/app/opengraph-image.alt.txt", "w").write("A portrait drawn as one continuous line beside the words: Your PFP, as one equation.")
open("web/src/app/twitter-image.alt.txt", "w").write("A portrait drawn as one continuous line beside the words: Your PFP, as one equation.")
print("ok")
