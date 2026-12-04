# Falmouth AI Caddie

GPS caddie for **Falmouth Country Club, Osprey (Championship 18), East Falmouth MA**, built from the Pocasset AI Caddie V3 code.

**Test site (v0.9.1, all 18 holes):** https://scottamcintire.github.io/falmouth-caddie/play/

This is a test site. The course map is **unverified**: outlines come from OpenStreetMap and hazards are labelled UNVERIFIED until checked on the course. Yardages are straight-line, without elevation or wind. Tee boxes on several holes are candidates, and a weak GPS signal is flagged (approximate above 10 m, paused above 25 m). Confirm hazards on the course; the app never says a shot is safe.

## What it does
Live GPS front/centre/back distances, hole flyover, mid-range and approach pictures with automatic zoom by distance to the green edge, bunker and water distances within 250 yd, simulation ("Move Me") for previewing a hole, tee selection, scorekeeping and round history, and an optional club advisor that needs a golfer profile you keep on your own phone. Scores, history and profile are stored only in your browser. Nothing is uploaded.

## What is not included
Daily pin positions, EZLocator, pin-sheet uploads, the separate nine-hole course and winter routing.

## Rollback points
Branches `rollback/v0.9.0` (previous release), `rollback/v0.8.1`, `rollback/v0.8.0` and `rollback/v0.4.2-hole09` (Hole 9 only).

## About this repository
`docs/` is the generated site served by GitHub Pages. The full source, build pipeline, tests and course data are kept in a private platform repository, so this public repository does not rebuild the site on its own. The folders `app/`, `tools/`, `tests/`, `prototype/` and `data/` here are an early Hole 9 snapshot kept for history, not the current source.

The Pocasset apps and repositories are not changed by anything here.

Map data © OpenStreetMap contributors (ODbL) · elevation USGS 3DEP (public domain) · canopy derived from USDA NAIP 2023 (public domain).
