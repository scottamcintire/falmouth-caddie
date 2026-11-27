# Falmouth AI Caddie

GPS caddie for **Falmouth Country Club — Osprey (Championship 18), East Falmouth MA**, built from the Pocasset AI Caddie V3 code.
Test site: https://scottamcintire.github.io/falmouth-caddie/ (Hole 9 only, awaiting owner review).

The Pocasset apps and repositories are not changed by anything here.

## Base
Pocasset V3 `/play/` at **v5.3.1** (`scottamcintire/pocasset-caddie-v3`, source commit `761e7a2`) — live GPS, front/centre/back,
tee and approach flyovers, zoom by nearest green edge (owner-approved v5.2.0), hazards within 250 yd and centre-only display
beyond 250 yd (v5.3.x), Move Me / simulated positions, tee choice, scoring. Left out on purpose: daily pins, EZLocator,
pin-sheet PDF upload (v5.4) and the Shot Advisor / club recommendations (v5.5+).

## Layout: reusable code vs Falmouth data
| Reusable (course-agnostic) | Falmouth-specific data |
|---|---|
| `app/` geo.js, flyover.js, caddie.js | `data/sources/` locked OSM extract, lidar, canopy (`SOURCES.lock.json`) |
| `tools/` pcv3.py, terrain.py, render_flyover.py, make_camera.py, osm_to_features.py, build_play.py, build_site.py | `data/course/`, `data/scorecard/` (Osprey card) |
| `style/` approved Pocasset flyover style (unchanged) | `data/holes/holeNN/` hole packages, renders, checks |
| `prototype/play_src/` page, `site_src/` home | `data/greens/holeNN/` green images + provenance |
| `tests/` | `docs/` = published site (generated) |

## Build Hole 9
```
python3 -I tools/osm_to_features.py data/sources/osm/osm_falmouth_hole09_area_2026-11-27.json data/sources/falmouth_course_features.geojson
python3 -I tools/pcv3.py standardize --hole 9 && python3 -I tools/pcv3.py check --hole 9
python3 -I tools/terrain.py grid --hole 9 && python3 -I tools/make_camera.py --hole 9 && python3 -I tools/render_flyover.py --hole 9
python3 -I tests/test_alignment.py --hole 9
python3 -I tools/build_play.py --holes 9 && python3 -I tests/make_ref_hole09.py && NODE_PATH=$(npm root -g) node tests/test_falmouth_play.js
python3 -I tools/build_site.py
```
Status, data concerns and the validation plan: `project/STATUS.md`.

Map data © OpenStreetMap contributors (ODbL) · elevation USGS 3DEP (public domain) · canopy derived from USDA NAIP 2023 (public domain).
