# Falmouth AI Caddie — status (Hole 9 test release v0.1.0, 27 Nov 2026)

## Hole 9 (par 4, Hcp 2; Blue 426 / White 393 / Red 343)
Published to the test site, **awaiting owner review**. Release tests: `tests/test_falmouth_play.js` 123/123 PASS (iPhone 13
emulation): front/centre/back equal an independent Python calculation at 13 positions, simulated and live; centre-only display
beyond 250 yd; zoom distance = nearest green edge; ≤3 hazard labels within 250 yd; hazard table identical simulated vs live;
Move Me; tee choice; scoring, OUT/IN/TOT, persistence; storage only under `falmouth_v1:`; no console errors.
`tests/test_alignment.py --hole 9`: PASS (every bunker/green sample lands on its own surface in both views).

## Data concerns for the owner (nothing has been changed to hide them)
1. **Tees vs card:** the three OSM tee boxes measure 376, 374 and 318 yd along the playing line — none within 10 yd of
   Blue 426 / White 393 / Red 343, so no tee box is assigned to a card tee. The 2023 aerial shows further unmapped tee-like
   areas behind and between the mapped boxes (`data/holes/hole09/checks/naip2023_osm_overlay.jpg`). The app shows the card
   yardage for your tee and offers the mapped boxes as unassigned simulation starts.
2. **Only one hazard mapped** (the bunker left of the green). No water or other bunkers on Hole 9 in OSM — confirm on the course.
3. **Green outline** (OSM, 13 points, 279 m²) matches the green on 2023 imagery and agrees with the supplied heat map's
   orientation (major-axis tilt 10.9° vs 8.4° viewed along the tee-to-green line) but is less elongated (aspect 1.58 vs 1.85).
   Front/centre/back use this outline.
4. **Green images** are the supplied screenshots, cropped, with the source app's pin marker removed; shown in the source's
   orientation (looking along the straight tee-to-green line, ~225°), not georeferenced. No elevation numbers, contour
   interval or slope % exist in the source and none are shown.
5. **Tee view** looks straight down the hole from behind the 376 yd box; the dogleg turns left. Camera can be re-aimed on request.
6. Lidar is 2021 (shape only); trees are illustrative (2023 canopy).

## Validation plan (before approving a hole)
- Tees: mapped boxes vs card ±10 yd; owner reports actual tee marker positions (recorded, never guessed).
- Green: outline vs current imagery (date recorded) + heat-map shape check; owner confirms front edge on course.
- Hazards: each bunker/water verified ≤2 yd / approximate ≤5 yd / wrong; missing ones recorded and added from a source.
- On course: 3+ phone GPS points (bunker edges, green front); median difference ≤3 yd.

## Next
Stop for owner approval of Hole 9 before Holes 1–8 and 10–18 (the Overpass query already covers the whole course area).

## v0.2.0-hole09-greenkit — 27 Nov 2026

- The Hole 9 Green tab heat map is now the greenkit rendering in the approved Pocasset style (owner visual approval and licensing approval, 27 Nov 2026). It is built with the AI Caddie platform (`ai-caddie-platform`, `pipeline/greens/run_greenkit_course.py`), and the platform build is byte-identical to this `docs/`.
- The 3D contour view is unchanged. The Green tab caption has been updated.
- Release test: 123/123 PASS, with the test unchanged.
- No change to GPS, yardages, tees, hazards, flyovers, Move Me or scoring.

## v0.2.1-hole09-greenkit — 27 Nov 2026

- The Hole 9 green has been re-rendered with the Falmouth reference style (owner request): contour lines about 18% more visible and shading slightly stronger.
- Shape, colour bands, elevation order, arrows and orientation are unchanged; the extraction is identical.
- Release test: 123/123.
- No change to GPS, tees, hazards or any other function.
