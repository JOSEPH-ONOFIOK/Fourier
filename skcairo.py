"""Tiny Cairo-style drawing API on top of skia-python.

skia-python installs as a prebuilt wheel on macOS, Windows and Linux, so there is no system
Cairo library to install. Only the calls these scripts use are implemented:
    import skcairo as cairo
"""
import math
import numpy as np
import skia

FORMAT_RGB24, FORMAT_ARGB32 = 0, 1
LINE_JOIN_ROUND = skia.Paint.kRound_Join
LINE_CAP_ROUND = skia.Paint.kRound_Cap
OPERATOR_OVER, OPERATOR_MULTIPLY = skia.BlendMode.kSrcOver, skia.BlendMode.kMultiply
FONT_SLANT_NORMAL, FONT_SLANT_ITALIC = 0, 1


class ImageSurface:
    def __init__(self, fmt, w, h):
        self.w, self.h = w, h
        self.surface = skia.Surface(w, h)
        if fmt == FORMAT_RGB24:
            self.surface.getCanvas().clear(skia.ColorBLACK)

    def flush(self):
        self.surface.flushAndSubmit()

    def get_data(self):
        """Pixels as BGRA bytes, same layout as Cairo's ARGB32 on little-endian machines."""
        return self.surface.toarray(colorType=skia.kBGRA_8888_ColorType).tobytes()

    def write_to_png(self, fname):
        self.surface.makeImageSnapshot().save(fname, skia.kPNG)


class Context:
    def __init__(self, target):
        self.target = target
        self.canvas = target.surface.getCanvas()
        self.color = skia.Color4f(0, 0, 0, 1)
        self.image = None                      # set by set_source_surface
        self.width, self.join, self.cap = 2.0, skia.Paint.kMiter_Join, skia.Paint.kButt_Cap
        self.blend = OPERATOR_OVER
        self.path = skia.Path()
        self.font = skia.Font(None, 10)

    # source and state
    def set_source_rgb(self, r, g, b): self.set_source_rgba(r, g, b, 1.0)
    def set_source_rgba(self, r, g, b, a=1.0):
        self.color = skia.Color4f(float(r), float(g), float(b), float(a)); self.image = None
    def set_source_surface(self, surf, x=0, y=0):
        self.image = (surf.surface.makeImageSnapshot(), x, y)
    def set_line_width(self, w): self.width = float(w)
    def set_line_join(self, j): self.join = j
    def set_line_cap(self, c): self.cap = c
    def set_operator(self, op): self.blend = op

    def _paint(self, style):
        p = skia.Paint(AntiAlias=True, Color4f=self.color, BlendMode=self.blend)
        if style == "stroke":
            p.setStyle(skia.Paint.kStroke_Style); p.setStrokeWidth(self.width)
            p.setStrokeJoin(self.join); p.setStrokeCap(self.cap)
        return p

    # path building
    def move_to(self, x, y): self.path.moveTo(float(x), float(y))
    def rel_move_to(self, dx, dy):
        n = self.path.countPoints(); pt = self.path.getPoint(n - 1) if n else skia.Point(0, 0)
        self.path.moveTo(pt.fX + dx, pt.fY + dy)
    def line_to(self, x, y): self.path.lineTo(float(x), float(y))
    def arc(self, x, y, r, a0, a1):
        if abs((a1 - a0) - 2*math.pi) < 1e-9:
            self.path.addCircle(float(x), float(y), float(r))
        else:
            oval = skia.Rect.MakeLTRB(x-r, y-r, x+r, y+r)
            self.path.arcTo(oval, math.degrees(a0), math.degrees(a1-a0), False)

    # drawing
    def stroke(self):
        self.canvas.drawPath(self.path, self._paint("stroke")); self.path = skia.Path()
    def fill(self):
        self.canvas.drawPath(self.path, self._paint("fill")); self.path = skia.Path()
    def paint(self):
        if self.image is not None:
            img, x, y = self.image
            self.canvas.drawImage(img, x, y, skia.SamplingOptions(), skia.Paint(BlendMode=self.blend))
        else:
            self.canvas.drawPaint(self._paint("fill"))

    # text
    def select_font_face(self, name, slant=FONT_SLANT_NORMAL, weight=0):
        style = skia.FontStyle.Italic() if slant == FONT_SLANT_ITALIC else skia.FontStyle.Normal()
        self.font = skia.Font(skia.Typeface(name, style), self.font.getSize())
    def set_font_size(self, s): self.font.setSize(float(s))
    def show_text(self, txt):
        n = self.path.countPoints()
        pt = self.path.getPoint(n - 1) if n else skia.Point(0, 0)
        x, y = pt.fX, pt.fY
        self.canvas.drawString(txt, x, y, self.font, self._paint("fill")); self.path = skia.Path()
        self.path.moveTo(x + self.font.measureText(txt), y)   # like Cairo, the pen ends after the text
