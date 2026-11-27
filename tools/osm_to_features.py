#!/usr/bin/env python3
"""Falmouth AI Caddie — convert the locked OpenStreetMap extract into the standard course-features GeoJSON that
tools/pcv3.py reads (same property names as the Pocasset V3 source: layer, holes, osm_id, osm_version, source, verified).

  python3 -I tools/osm_to_features.py data/sources/osm/<extract>.json data/sources/falmouth_course_features.geojson

Geometry is copied unchanged. Only the hole ASSIGNMENT is derived here, by fixed rules (recorded on each feature):
  * playing lines (golf=hole) and greens/fairways that carry an OSM ref -> that hole number (Osprey course refs 1-18);
  * tees -> the hole whose playing-line START is nearest (within 70 m), else the nearest line;
  * other features (bunkers, water, untagged fairways, paths) -> the nearest playing line, plus any other line within 25 m.
Talon (nine-hole) refs are ignored in this version. Standard library only."""
import json, math, sys

src, out = sys.argv[1], sys.argv[2]
D = json.load(open(src))
R = 6371008.8
LAYER = {'hole': 'hole', 'green': 'green', 'fairway': 'fairway', 'tee': 'tee', 'bunker': 'bunker',
         'water_hazard': 'water', 'lateral_water_hazard': 'water', 'cartpath': 'path', 'path': 'path'}
lat0 = sum(c[1] for f in D['features'] for c in f['coords']) / sum(len(f['coords']) for f in D['features'])
k = math.cos(math.radians(lat0))
en = lambda c: (c[0] * math.pi / 180 * R * k, c[1] * math.pi / 180 * R)


def seg(q, a, b):
    vx, vy = b[0] - a[0], b[1] - a[1]; d = vx * vx + vy * vy
    t = max(0, min(1, ((q[0] - a[0]) * vx + (q[1] - a[1]) * vy) / d)) if d else 0
    return math.hypot(q[0] - a[0] - t * vx, q[1] - a[1] - t * vy)


def osprey_ref(t):
    r = str(t.get('ref', '')).strip()
    return int(r) if r.isdigit() and 1 <= int(r) <= 18 else None


lines = {}
for f in D['features']:
    t = f['tags']
    if t.get('golf') == 'hole' and osprey_ref(t):
        lines[osprey_ref(t)] = [en(c) for c in f['coords']]

feats = []
for f in D['features']:
    t = f['tags']; kind = t.get('golf') or ('water_hazard' if t.get('natural') == 'water' else None)
    layer = LAYER.get(kind)
    if not layer:
        continue
    P = [en(c) for c in f['coords']]
    dist = {h: min(seg(p, L[i - 1], L[i]) for p in P for i in range(1, len(L))) for h, L in lines.items()}
    ref = osprey_ref(t)
    if layer == 'hole':
        if not ref:
            continue
        holes, rule = [ref], 'OSM ref'
    elif layer in ('green', 'fairway') and ref:
        holes, rule = [ref], 'OSM ref'
    elif layer == 'tee':
        cx, cy = sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)
        st = {h: math.hypot(cx - L[0][0], cy - L[0][1]) for h, L in lines.items()}
        h = min(st, key=st.get)
        holes, rule = ([h], 'nearest playing-line start (%.0f m)' % st[h]) if st[h] <= 70 else ([min(dist, key=dist.get)], 'nearest playing line')
    else:
        h = min(dist, key=dist.get)
        holes = sorted({h} | {x for x, d in dist.items() if d <= 25})
        rule = 'nearest playing line (%.0f m)' % dist[h] + ('; also within 25 m of another line' if len(holes) > 1 else '')
    closed = f['coords'][0] == f['coords'][-1] and len(f['coords']) > 3
    geom = {'type': 'Polygon', 'coordinates': [f['coords']]} if closed and layer != 'hole' else {'type': 'LineString', 'coordinates': f['coords']}
    props = {'feature_id': '%s-osm-w%s' % (layer, f['osm_id'].split('/')[1]), 'layer': layer, 'holes': holes,
             'source': 'osm', 'osm_id': f['osm_id'], 'osm_version': f['version'], 'verified': False, 'hole_assignment': rule}
    if layer == 'hole':
        props.update({'playing_line': True, 'ref': str(ref), 'hole_number_source': 'OSM ref'})
    if layer == 'water':
        props['water_type'] = 'lateral' if kind == 'lateral_water_hazard' else 'water_hazard'
    feats.append({'type': 'Feature', 'geometry': geom, 'properties': props})

meta = {'built_by': 'tools/osm_to_features.py', 'from': src.split('/')[-1], 'osm_base': D.get('osm_base'),
        'licence': D.get('licence'), 'note': 'Geometry unchanged from OSM; hole assignment derived by the rules in the tool.'}
json.dump({'type': 'FeatureCollection', 'metadata': meta, 'features': feats}, open(out, 'w'), indent=1)
for f in feats:
    if 9 in f['properties']['holes']:
        print(f['properties']['layer'], f['properties']['osm_id'], f['properties']['holes'], f['properties']['hole_assignment'])
print(len(feats), 'features ->', out)
