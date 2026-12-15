"""Draws original example NFTs for the site: our own made-up characters, no real collection's art.

Each one is a round creature, head and shoulders, on a flat background with bold outlines, which is
the kind of art the one-line pipeline draws best. Traits are picked from a seed, so a seed always
gives the same character.

    .venv/bin/python -I scripts/make_example_nfts.py            # writes art/examples/*.png
"""
import math, os, random, sys
import skia

S = 1024
INK = skia.Color(29, 26, 36)
OUT = os.path.join(os.path.dirname(__file__), "..", "art", "examples")

BGS = [(246, 233, 205), (196, 232, 214), (190, 220, 246), (222, 206, 245), (250, 208, 190), (244, 240, 170)]
SKINS = [(255, 176, 120), (140, 200, 255), (176, 236, 150), (255, 150, 186), (196, 164, 255), (255, 214, 92)]
HOODIES = [(237, 84, 69), (52, 64, 120), (40, 150, 120), (250, 250, 245), (120, 70, 160), (30, 30, 36)]


def paint(rgb, alpha=255):
    return skia.Paint(Color=skia.Color(*rgb, alpha), AntiAlias=True)


def ink(w=16):
    return skia.Paint(Color=INK, AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=w,
                      StrokeJoin=skia.Paint.kRound_Join, StrokeCap=skia.Paint.kRound_Cap)


def fill_ink(c, path, rgb, w=16):
    c.drawPath(path, paint(rgb))
    c.drawPath(path, ink(w))


def oval(cx, cy, rx, ry):
    p = skia.Path(); p.addOval(skia.Rect(cx - rx, cy - ry, cx + rx, cy + ry)); return p


def shade(rgb, f):
    return tuple(max(0, min(255, int(v * f))) for v in rgb)


def draw(seed, **force):
    r = random.Random(seed)
    bg, skin, hood = r.choice(BGS), r.choice(SKINS), r.choice(HOODIES)
    hood = force.get("hood", hood)
    eyes = r.choice(["round", "sleepy", "spiral", "wink", "star"])
    mouth = r.choice(["smile", "open", "tooth", "cat"])
    hat = r.choice(["beanie", "sprout", "crown", "antenna", "headphones", "none"])
    ears = r.random() < 0.5
    tilt = r.uniform(-7, 7)

    surf = skia.Surface(S, S); c = surf.getCanvas()
    c.clear(skia.Color(*bg))

    # shoulders: a hoodie with a sine-wave print
    body = skia.Path()
    body.moveTo(170, S + 40); body.cubicTo(190, 860, 330, 770, 512, 770)
    body.cubicTo(694, 770, 834, 860, 854, S + 40); body.close()
    fill_ink(c, body, hood)
    wave = skia.Path(); wave.moveTo(390, 930)
    for i in range(1, 41):
        x = 390 + i * 6; wave.lineTo(x, 930 - 26 * math.sin(i / 40 * 2 * math.pi * 1.5))
    c.drawPath(wave, skia.Paint(Color=skia.Color(*shade(hood, 0.55) if sum(hood) > 300 else (250, 240, 220)),
                                AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=12, StrokeCap=skia.Paint.kRound_Cap))
    # drawstrings
    for x in (450, 574):
        c.drawLine(x, 800, x + r.uniform(-8, 8), 870, ink(10))

    c.save(); c.rotate(tilt, 512, 520)
    if ears:
        for sx in (-1, 1):
            e = skia.Path(); e.moveTo(512 + sx * 170, 300); e.quadTo(512 + sx * 300, 150, 512 + sx * 290, 330); e.close()
            fill_ink(c, e, skin)
    head = skia.Path()
    head.moveTo(512, 250)
    head.cubicTo(760, 250, 850, 400, 840, 560)
    head.cubicTo(830, 730, 690, 800, 512, 800)
    head.cubicTo(330, 800, 190, 730, 184, 560)
    head.cubicTo(178, 390, 270, 250, 512, 250)
    fill_ink(c, head, skin)
    # cheeks
    for x in (322, 702):
        c.drawPath(oval(x, 640, 52, 30), paint((255, 110, 120), 110))

    # eyes
    ex, ey = (400, 624), 520
    for i, x in enumerate(ex):
        kind = eyes if not (eyes == "wink" and i == 1) else "closed"
        if eyes == "wink" and i == 0:
            kind = "round"
        if kind == "round":
            fill_ink(c, oval(x, ey, 62, 70), (255, 255, 255), 12)
            c.drawPath(oval(x + 12, ey + 10, 34, 40), skia.Paint(Color=INK, AntiAlias=True))
            c.drawPath(oval(x + 24, ey - 6, 11, 11), paint((255, 255, 255)))
        elif kind == "sleepy":
            fill_ink(c, oval(x, ey, 60, 52), (255, 255, 255), 12)
            c.drawPath(oval(x, ey + 14, 30, 30), skia.Paint(Color=INK, AntiAlias=True))
            lid = skia.Path(); lid.addArc(skia.Rect(x - 60, ey - 52, x + 60, ey + 52), 180, 180); lid.close()
            fill_ink(c, lid, shade(skin, 0.85), 12)
        elif kind == "spiral":
            fill_ink(c, oval(x, ey, 62, 66), (255, 255, 255), 12)
            sp = skia.Path(); sp.moveTo(x, ey)
            for t in range(1, 160):
                a = t / 160 * 2 * math.pi * 2.6; rr = t / 160 * 50
                sp.lineTo(x + rr * math.cos(a), ey + rr * math.sin(a))
            c.drawPath(sp, ink(9))
        elif kind == "star":
            st = skia.Path()
            for k in range(10):
                a = -math.pi / 2 + k * math.pi / 5; rr = 64 if k % 2 == 0 else 28
                (st.moveTo if k == 0 else st.lineTo)(x + rr * math.cos(a), ey + rr * math.sin(a))
            st.close(); fill_ink(c, st, (255, 214, 64), 12)
        else:  # closed
            cl = skia.Path(); cl.moveTo(x - 50, ey + 4); cl.quadTo(x, ey - 40, x + 50, ey + 4)
            c.drawPath(cl, ink(14))
    # brows on half the characters
    if r.random() < 0.5:
        for x in ex:
            c.drawLine(x - 40, 420 + r.uniform(-10, 4), x + 40, 420 + r.uniform(-10, 4), ink(12))

    # mouth
    if mouth == "smile":
        m = skia.Path(); m.moveTo(460, 655); m.quadTo(512, 715, 564, 655); c.drawPath(m, ink(14))
    elif mouth == "open":
        m = skia.Path(); m.moveTo(450, 650); m.quadTo(512, 760, 574, 650); m.close()
        fill_ink(c, m, (120, 30, 50), 12)
        c.drawPath(oval(512, 700, 26, 14), paint((255, 120, 140)))
    elif mouth == "tooth":
        m = skia.Path(); m.moveTo(450, 650); m.quadTo(512, 730, 574, 650); m.close()
        fill_ink(c, m, (120, 30, 50), 12)
        t = skia.Path(); t.addRect(skia.Rect(490, 652, 528, 680)); fill_ink(c, t, (255, 255, 255), 8)
    else:
        m = skia.Path(); m.moveTo(456, 655); m.quadTo(484, 690, 512, 658); m.quadTo(540, 690, 568, 655)
        c.drawPath(m, ink(13))

    # headwear
    if hat == "beanie":
        b = skia.Path(); b.moveTo(250, 380); b.cubicTo(260, 150, 764, 150, 774, 380); b.close()
        col = r.choice(HOODIES[:3])
        fill_ink(c, b, col)
        band = skia.Path(); band.addRoundRect(skia.Rect(236, 350, 788, 420), 30, 30); fill_ink(c, band, shade(col, 0.8))
        fill_ink(c, oval(512, 170, 52, 52), (250, 245, 235))
    elif hat == "sprout":
        c.drawLine(512, 252, 520, 150, ink(14))
        for sx in (-1, 1):
            lf = skia.Path(); lf.moveTo(520, 160); lf.quadTo(520 + sx * 110, 60, 520 + sx * 150, 150)
            lf.quadTo(520 + sx * 80, 200, 520, 160); fill_ink(c, lf, (110, 200, 110), 12)
    elif hat == "crown":
        cr = skia.Path(); cr.moveTo(380, 290); cr.lineTo(360, 150); cr.lineTo(440, 220); cr.lineTo(512, 120)
        cr.lineTo(584, 220); cr.lineTo(664, 150); cr.lineTo(644, 290); cr.close()
        fill_ink(c, cr, (255, 206, 64), 14)
        for x in (440, 512, 584):
            fill_ink(c, oval(x, 262, 14, 14), (237, 84, 69), 8)
    elif hat == "antenna":
        for sx in (-1, 1):
            a = skia.Path(); a.moveTo(512 + sx * 90, 262); a.quadTo(512 + sx * 130, 160, 512 + sx * 180, 120)
            c.drawPath(a, ink(12)); fill_ink(c, oval(512 + sx * 180, 116, 30, 30), (255, 214, 64), 12)
    elif hat == "headphones":
        band = skia.Path(); band.addArc(skia.Rect(176, 180, 848, 760), 200, 140)
        c.drawPath(band, ink(40))
        c.drawPath(band, skia.Paint(Color=skia.Color(*hood), AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=22))
        for x in (190, 834):
            p = skia.Path(); p.addRoundRect(skia.Rect(x - 50, 430, x + 50, 600), 40, 40); fill_ink(c, p, hood)
    c.restore()

    traits = dict(seed=seed, eyes=eyes, mouth=mouth, hat=hat, ears=ears)
    return surf.makeImageSnapshot(), traits


if __name__ == "__main__":
    # hero gets a red hoodie: a black one turns into a solid block in the risograph (black = every ink at full)
    picks = {"hero": (14, {"hood": HOODIES[0]}), "partner": (15, {}), "test-a": (6, {}), "test-b": (7, {}), "test-c": (4, {})}
    if len(sys.argv) > 1 and sys.argv[1] == "sheet":  # preview many seeds to choose from
        n = int(sys.argv[2]) if len(sys.argv) > 2 else 24
        sheet = skia.Surface(256 * 6, 256 * ((n + 5) // 6)); sc = sheet.getCanvas(); sc.clear(skia.ColorWHITE)
        for i in range(n):
            img, t = draw(i)
            sc.drawImageRect(img, skia.Rect.MakeXYWH((i % 6) * 256, (i // 6) * 256, 256, 256))
            print(i, t)
        sheet.makeImageSnapshot().save(sys.argv[3] if len(sys.argv) > 3 else "sheet.png", skia.kPNG)
    else:
        os.makedirs(OUT, exist_ok=True)
        for name, (seed, force) in picks.items():
            img, t = draw(seed, **force)
            img.save(os.path.join(OUT, name + ".png"), skia.kPNG)
            print(name, t)
