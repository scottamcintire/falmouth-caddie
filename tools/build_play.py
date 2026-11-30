#!/usr/bin/env python3
"""Falmouth AI Caddie — assemble the /play/ page (generated; safe to delete and rebuild).
  python3 -I tools/build_play.py --holes 9   ->  prototype/play/
course.js : GPS data for the built holes (green centre + outline and playing line from the standardized hole package,
            i.e. the locked OSM source), the green images, the club scorecard and the list of built holes.
holes/    : per-hole flyover data (features, views, terrain) — same data as the hole package.
Adapted from Pocasset V3 tools/build_play.py (761e7a2): Pocasset's production-V2.3.1 green data and EZLocator pin
models are replaced by the Falmouth hole packages; no pins. Changes nothing outside prototype/play/."""
import argparse, hashlib, json, os, shutil, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
P = lambda *a: os.path.join(ROOT, *a)
sha = lambda p: hashlib.sha256(open(p, 'rb').read()).hexdigest()
ap = argparse.ArgumentParser(); ap.add_argument('--holes', type=int, nargs='+', required=True); a = ap.parse_args()
out = P('prototype', 'play')
if os.path.exists(out): shutil.rmtree(out)
for d in ('img', 'holes'): os.makedirs(os.path.join(out, d))
for f in ('geo.js', 'flyover.js', 'caddie.js'): shutil.copy2(P('app', f), os.path.join(out, f))
if os.path.exists(P('app', 'advisor.js')): shutil.copy2(P('app', 'advisor.js'), os.path.join(out, 'advisor.js'))   # optional module (v0.4.0)
shutil.copy2(P('prototype', 'play_src', 'index.html'), os.path.join(out, 'index.html'))
sc = json.load(open(P('data', 'scorecard', 'osprey_scorecard.json')))
for t, e in sc['original']['tees'].items():
    assert sum(e['yards']) == e['total'] and len(e['yards']) == 18, t
assert sum(sc['par']) == 72 and len(sc['par']) == 18
green_map, hole_paths, green_images = {}, {}, {}
for n in sorted(a.holes):
    hd = P('data', 'holes', 'hole%02d' % n)
    H = json.load(open(os.path.join(hd, 'hole.json'))); F = json.load(open(os.path.join(hd, 'features.geojson')))['features']
    g = [f for f in F if f['properties']['class'] == 'green']; c = [f for f in F if f['properties']['class'] == 'centerline']
    if len(g) != 1 or len(c) != 1: sys.exit('STOP: hole %d needs one green and one playing line' % n)
    ring = g[0]['geometry']['coordinates'][0]
    green_map[str(n)] = {'center': H['frame']['origin_lonlat'], 'ring': ring[:-1] if ring[0] == ring[-1] else ring}
    hole_paths[str(n)] = c[0]['geometry']['coordinates']
    ga = P('data', 'greens', 'hole%02d' % n, 'green_asset.json')
    if os.path.exists(ga):
        GA = json.load(open(ga)); imgs = {}
        for k, e in GA['files'].items():
            src = P('data', 'greens', 'hole%02d' % n, k)
            if sha(src) != e['sha256']: sys.exit('STOP: green image %s does not match its recorded checksum' % k)
            shutil.copy2(src, os.path.join(out, 'img', k)); imgs['contours3d' if '3d' in k else 'heatmap'] = 'img/' + k
        green_images[str(n)] = imgs
    views = {}
    for v in ('tee', 'approach'):   # same view records as Pocasset build_prototype.py
        pj = json.load(open(os.path.join(hd, 'render', 'hole%02d_%s.json' % (n, v))))
        shutil.copy2(os.path.join(hd, 'render', pj['image']), os.path.join(out, 'img', pj['image'])); pj['image'] = 'img/' + pj['image']; views[v] = pj
    D = {'hole': H, 'features': json.load(open(os.path.join(hd, 'features.geojson'))), 'views': views, 'terrain': json.load(open(os.path.join(hd, 'terrain.json')))}
    open(os.path.join(out, 'holes', 'hole%02d.js' % n), 'w').write('window.PLAYHOLES=window.PLAYHOLES||{};PLAYHOLES[%d]=' % n + json.dumps(D, separators=(',', ':')) + ';\n')
course = {'green_map': green_map, 'hole_paths': hole_paths, 'green_images': green_images, 'scorecard': sc, 'flyover_holes': sorted(a.holes),
          'source': {'course_features_sha256': json.load(open(P('data', 'sources', 'SOURCES.lock.json')))['sources'][1]['sha256']}}
open(os.path.join(out, 'course.js'), 'w').write('window.COURSE=' + json.dumps(course, separators=(',', ':')) + ';\n')
print('play built:', out, '| holes', sorted(a.holes), '|', sorted(os.listdir(os.path.join(out, 'img'))))
