#!/usr/bin/env python3
"""Independent reference values for tests/test_falmouth_play.js (Python, not the page's JavaScript):
points on Hole 9's playing line at set yardages from the green centre, plus side and off-course points, with the
expected front/centre/back (pcv3.prod_green_extents = Pocasset's production method) and nearest-green-edge yards."""
import json, math, os, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); sys.path.insert(0, os.path.join(ROOT, 'tools'))
import pcv3
YPM = 1.0936132983
F = json.load(open(os.path.join(ROOT, 'data/holes/hole09/features.geojson')))['features']
H = json.load(open(os.path.join(ROOT, 'data/holes/hole09/hole.json')))
g = [f for f in F if f['properties']['class'] == 'green'][0]['geometry']['coordinates'][0]
L = [f for f in F if f['properties']['class'] == 'centerline'][0]['geometry']['coordinates']
c = H['frame']['origin_lonlat']; R = pcv3.R_EARTH; k = math.cos(math.radians(c[1]))
xy = lambda p: ((p[0] - c[0]) * math.pi / 180 * R * k, (p[1] - c[1]) * math.pi / 180 * R)
ll = lambda x, y: [c[0] + x / (math.pi / 180 * R * k), c[1] + y / (math.pi / 180 * R)]
pts = [(0, 0)] + [xy(p) for p in reversed(L)]
def along(yd):
    m = yd / YPM; acc = 0
    for i in range(1, len(pts)):
        d = math.dist(pts[i - 1], pts[i])
        if acc + d >= m:
            f = (m - acc) / d; return ll(pts[i - 1][0] + f * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + f * (pts[i][1] - pts[i - 1][1]))
        acc += d
ring = [xy(p) for p in g[:-1]]
def edge(p):
    q = xy(p); inside = False; best = 1e9
    for i in range(len(ring)):
        a, b = ring[i], ring[i - 1]
        if (a[1] > q[1]) != (b[1] > q[1]) and q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]: inside = not inside
        vx, vy = b[0] - a[0], b[1] - a[1]; t = max(0, min(1, ((q[0] - a[0]) * vx + (q[1] - a[1]) * vy) / (vx * vx + vy * vy)))
        best = min(best, math.hypot(q[0] - a[0] - t * vx, q[1] - a[1] - t * vy))
    return 0 if inside else best * YPM
out = []
for name, p in [('line %d' % y, along(y)) for y in (370, 320, 300, 261, 251, 250, 200, 150, 100, 60, 40, 20)] + \
               [('20 m left of 150', None), ('off course 1 km', [c[0] + 0.012, c[1]])]:
    if p is None:
        a = xy(along(150)); b = xy(along(155)); ux, uy = (a[0] - b[0]), (a[1] - b[1]); n = math.hypot(ux, uy)
        p = ll(a[0] - uy / n * 20, a[1] + ux / n * 20)
    r, fr, bk = pcv3.prod_green_extents(c, g, p)
    out.append({'name': name, 'lonlat': p, 'center': round(r * YPM), 'front': round(abs(r - fr) * YPM), 'back': round(abs(r - bk) * YPM), 'edge_yd': edge(p)})
json.dump(out, open(os.path.join(ROOT, 'tests', 'ref_hole09.json'), 'w'), indent=1)
for o in out: print(o['name'], o['front'], o['center'], o['back'], round(o['edge_yd'], 1))
