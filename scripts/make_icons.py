"""Site icons from the hero NFT's own equation: its first few terms (one loose loop, as in the logo),
drawn as a gradient line on the dark ground with the orange pen circle at the start.
Writes web/src/app/favicon.ico (16/32/48), icon.png (512) and apple-icon.png (180)."""
import io, json, numpy as np, skia
from PIL import Image

N, M = 5, 16384
d = json.load(open("web/public/hero.json"))
C = np.zeros(M, complex)
for k, a, b in d["terms"]:
    if abs(k) <= N: C[k % M] = a + 1j * b
z = np.fft.ifft(C) * M
z = z - (z.real.min() + z.real.max()) / 2 - 1j * (z.imag.min() + z.imag.max()) / 2
span = max(np.ptp(z.real), np.ptp(z.imag))
stops = np.array([[96, 84, 222], [176, 60, 168], [237, 84, 69], [250, 184, 64]])


def render(S, line_frac, radius_frac):
    surf = skia.Surface(S, S); c = surf.getCanvas()
    c.clear(skia.Color(0, 0, 0, 0))
    c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeWH(S, S), S * radius_frac, S * radius_frac),
                skia.Paint(AntiAlias=True, Color=skia.Color(14, 13, 18)))
    sc = S * 0.66 / span
    P = lambda q: (S / 2 + q.real * sc, S / 2 + q.imag * sc)
    p = skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=max(1.2, S * line_frac),
                   StrokeCap=skia.Paint.kRound_Cap, StrokeJoin=skia.Paint.kRound_Join)
    CH = 128
    for a in range(0, M, CH):
        t = (a + CH / 2) / M * 3; i = min(2, int(t)); f = t - i
        p.setColor(skia.Color(*[int(v) for v in stops[i] * (1 - f) + stops[i + 1] * f]))
        seg = z[a:a + CH + 1] if a + CH < M else np.r_[z[a:], z[:1]]
        path = skia.Path(); path.moveTo(*P(seg[0]))
        for q in seg[1:]: path.lineTo(*P(q))
        c.drawPath(path, p)
    x, y = P(z[0])  # the pen: orange circle where the line starts
    c.drawCircle(x, y, S * 0.075, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style,
                                            StrokeWidth=max(1, S * 0.03), Color=skia.Color(232, 105, 46)))
    return Image.open(io.BytesIO(bytes(surf.makeImageSnapshot().encodeToData()))).convert("RGBA")


render(512, 0.045, 0.22).save("web/src/app/icon.png")
render(180, 0.05, 0.0).save("web/src/app/apple-icon.png")  # iOS rounds the corners itself
big = render(256, 0.07, 0.2)  # thicker line so it still reads at 16 px
big.save("web/src/app/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
print("ok")
