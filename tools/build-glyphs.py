#!/usr/bin/env python3
"""看板の漢字を、フォントの「輪郭の線」に変換する道具。
ネオン管は、太い明朝体の文字のふちをなぞって光る。

使い方（プロジェクトの一番上のフォルダで）:
  python3 -I tools/build-glyphs.py /path/to/SourceHanSerifJP-Bold.otf 遊 道 具 学
  ※ fonttools が要る:  python3 -m venv venv && venv/bin/pip install fonttools

出力: src/data/kanji-strokes.js
 座標は 109x109 の枠（上が y=0）。[x,y,x,y,...] の輪郭1本ずつ（最後は最初の点と同じ＝閉じた線）。

フォント: Source Han Serif JP Bold（源ノ明朝）© 2017-2022 Adobe, SIL Open Font License 1.1
  https://github.com/adobe-fonts/source-han-serif
  ここに入る輪郭データは、フォントの文字の形から作ったものです。
"""
import json, math, os, sys
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import RecordingPen

if len(sys.argv) < 3:
    sys.exit(__doc__)
font = TTFont(sys.argv[1])
chars = sys.argv[2:]
cmap = font.getBestCmap(); gs = font.getGlyphSet()
EM_TOP = 880      # 源ノ明朝の仮想ボディ（-120〜880）の上端
SCALE = 109 / 1000

def cubic(p0, p1, p2, p3, n=12):
    out = []
    for i in range(1, n + 1):
        t = i / n; u = 1 - t
        out.append((u**3*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t**3*p3[0],
                    u**3*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t**3*p3[1]))
    return out

def qcurve(pts, start):
    # TrueType の二次曲線（念のため）
    out, cur = [], start
    offs = list(pts)
    for i, p in enumerate(offs[:-1]):
        nxt = offs[i + 1]
        end = p if False else ((p[0] + nxt[0]) / 2, (p[1] + nxt[1]) / 2) if i < len(offs) - 2 else nxt
        for k in range(1, 9):
            t = k / 8
            out.append(((1-t)**2*cur[0] + 2*(1-t)*t*p[0] + t*t*end[0], (1-t)**2*cur[1] + 2*(1-t)*t*p[1] + t*t*end[1]))
        cur = end
    return out

def rdp(pts, eps):
    if len(pts) < 3: return pts
    (x1, y1), (x2, y2) = pts[0], pts[-1]
    dx, dy = x2 - x1, y2 - y1; L = math.hypot(dx, dy) or 1e-9
    idx, dmax = 0, 0
    for i in range(1, len(pts) - 1):
        d = abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / L
        if d > dmax: idx, dmax = i, d
    if dmax > eps:
        return rdp(pts[:idx + 1], eps)[:-1] + rdp(pts[idx:], eps)
    return [pts[0], pts[-1]]

def contours(glyph):
    pen = RecordingPen(); glyph.draw(pen)
    res, cur, last = [], [], None
    for op, args in pen.value:
        if op == 'moveTo': cur = [args[0]]; last = args[0]
        elif op == 'lineTo': cur.append(args[0]); last = args[0]
        elif op == 'curveTo':
            cur += cubic(last, args[0], args[1], args[2]); last = args[2]
        elif op == 'qCurveTo':
            cur += qcurve(args, last); last = cur[-1]
        elif op in ('closePath', 'endPath'):
            if len(cur) > 2: res.append(cur)
            cur = []
    return res

result = {}
for ch in chars:
    name = cmap[ord(ch)]
    loops = []
    for c in contours(gs[name]):
        if c[0] != c[-1]: c = c + [c[0]]
        # 閉じた線は、いちばん遠い点で2つに分けてから間引く（始点=終点だと間引きが壊れるため）
        far = max(range(len(c)), key=lambda i: (c[i][0]-c[0][0])**2 + (c[i][1]-c[0][1])**2)
        c = rdp(c[:far + 1], 1.1)[:-1] + rdp(c[far:], 1.1)
        flat = []
        for x, y in c:
            flat += [round(x * SCALE, 1), round((EM_TOP - y) * SCALE, 1)]
        loops.append(flat)
    result[ch] = loops
    print(ch, name, len(loops), '本の輪郭', sum(len(l) // 2 for l in loops), '点')

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
header = """// 自動生成: tools/build-glyphs.py（手で直さない）
// 看板の漢字の「輪郭の線」。座標は 109x109 の枠、上が y=0、[x,y,x,y,...]。最後は最初の点と同じ（閉じた線）。
// 出典フォント: Source Han Serif JP Bold © 2017-2022 Adobe, SIL Open Font License 1.1
//   https://github.com/adobe-fonts/source-han-serif
"""
open(os.path.join(root, 'src/data/kanji-strokes.js'), 'w', encoding='utf8').write(
    header + 'export const KANJI_STROKES = ' + json.dumps(result, ensure_ascii=False, separators=(',', ':')) + ';\n')
print('→ src/data/kanji-strokes.js')
