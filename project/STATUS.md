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

## v0.3.0-hole09-ui — 30 Nov 2026 (Phase 2: simplified interface)

- **Navigation:** one row (‹ | view ↻ | ›) cycling Flyover → Approach → Green. Auto Hole and automatic hole switching are removed, as are the bottom tabs and the Tee/Approach buttons.
- **Round and GPS:** one round/GPS pill:
  - Start Round (neutral);
  - Acquiring GPS (amber);
  - LIVE ±yd (green);
  - NO GPS or GPS OFF (red);
  - SIMULATION (amber).

  GPS is off until Start Round. End Round saves the round and stops GPS.
- **Simulation:** opened only from the ⋯ menu; its controls are hidden otherwise, and GPS stays off while it runs.
- **Automatic view:** one switch, Flyover → Approach, at 200 yd on live GPS. A manual choice wins for the rest of the hole.
- **Score:** one tap, via the SCORE button.
- **Unchanged:** GPS distance code, zoom, hazards, assets and coordinates.
- **Tests:** release test 142/142, extended from 123, including iPhone SE, 13 and 15 Pro Max layouts.
- **Rollback:** v0.2.1 = `811946e`.

## v0.3.1-hole09 — 30 Nov 2026 (refinements from iPhone testing)

- **Automatic Approach view:** the 200 yd switch now also works in simulation, including a Move Me jump straight inside 200 yd. It happens once per hole, a manual choice wins, it never switches back and never goes to Green.
- **Hazard table:** it now uses the same 250 yd rule as the map labels. Before, it listed every hazard in the corridor, which is why a bunker 347+ yd away appeared.
- **Navigation:** the navigation row is part of the sticky header, so it stays on screen with the yardages.
- **Score:** an unsaved hole shows par in grey as a default. Changes stay pending until Save; saved scores are kept, and nothing is recorded automatically.
- **Green view (BL-001):** the greenkit rendering is the only Green view. The screenshot-style 3D view and its toggle are removed from play; the screenshots stay in `data/`.
- **Simulation:** shorter wording and no repeated status line. A tee change moves the golfer only to a verified mapped tee for that set; Hole 9 has none, so the position is kept. Exit during a round resumes live GPS.
- **Technical notes:** moved under "About". The attribution and the unverified-map warning stay visible.
- **Tests:** release test 152/152. Rollback: v0.3.0 `bba0787`.

## v0.3.2-hole09 — 30 Nov 2026 (view selection and zoom)

- **Cause of the 16 yd Flyover:** progressive zoom also applied to the Flyover image, as in Pocasset. A Flyover left in place, by a button tap or after the one-time 200 yd switch was used up, was therefore magnified instead of switching to the Approach image.
- **Fix:**
  - Zoom applies to the Approach image only; Flyover always shows the whole hole.
  - Inside 100 yd (left again only beyond 110 yd), the view button cycles Approach ↔ Green, and a button-chosen Flyover moves to Approach once.
  - The full-hole Flyover is in the ⋯ menu and stays until the view button is tapped.
  - The 200 yd one-time switch (live and simulation) is unchanged.
- **Tests:** release test 161/161. Rollback: v0.3.1 `9aeaa9a`.

## v0.3.3-hole09 — 30 Nov 2026 (BL-024: Approach switch from picture coverage)

- **Measurement:** the existing Approach picture shows a golfer on the playing line only from about 104 yd in. Beyond that the dot is below the picture: at 134 yd it would be about 1.8 picture-heights below.
- **Change:** the automatic switch is now set per hole from that coverage (5% margin, rounded down to 5 yd, capped at 200), which gives **100 yd** for Hole 9. An optional course value `approach_switch_yd` can override it. Live and simulation behave the same.
- **Unchanged:** zoom formula, Approach ↔ Green inside 100 yd with the 110 yd release, Flyover from the menu, imagery, coordinates, scoring and GPS distances.
- **Tests:** release test 162/162. Rollback: v0.3.2 `64596c3`.

## v0.4.0-hole09 — 30 Nov 2026 (compact Shot Advisor + private golfer profile)

- **Advisor:** the Pocasset Shot Advisor (`app/advisor.js`) plus four platform additions: a controlled swing; clubs to avoid from a tight lie; partial swings preferred over an equally good full swing; swing labels (¼ ½ ¾ Ctrl). ATTACK / PLAY SMART and TIGHT LIE / ROUGH are kept. No Pocasset hole rules.
- **Bar:** a compact advisor bar (52 px) directly below the image, collapsed by default and updating live. Tap to expand for full club, swing, typical range, target and reasons, plus the limits (typical yards, not carry; hazards unverified). It collapses on hole change.
- **Profile:** loaded only from a private one-time link (URL fragment). It is stored on the phone (`aic_profile_v1`) and removed from the address bar. No profile, or advice turned off in the ⋯ menu, means no bar. No personal data is in this repository.
- **Tests:** release test 176/176 public (the owner-profile checks run privately). Rollback: v0.3.3 `8603016`.

## v0.4.1-hole09 — 30 Nov 2026 (Shot Advisor refinement)

- **Visibility fix:** in v0.4.0 the advisor bar sat below the image, which is taller than the screen, so it was off-screen. The bar (52 px) is now anchored to the bottom of the screen in Flyover and Approach, inside the safe area, and hidden on Green and Score.
- **Panel:** tapping opens it upward. Each recommendation shows the full club, swing, typical range, a **large estimated remaining yardage** (with its range, and "short"/"past" where relevant), the reasons and the limits.
- **Remaining yardage:** measured from the projected landing point along the playing line (dogleg-aware), not by subtraction.
- **Unchanged:** the recommendation choices.
- **Tests:** release test 186/186 public (189 with the owner's profile). Rollback: v0.4.0 `7a26434`.

## v0.4.2-hole09 — 30 Nov 2026 (advisor refinements)

- **Close control:** a × button (44 px) in the upper right of the expanded advisor. The bottom chevron stays.
- **ATTACK vs PLAY SMART:** when the green is reachable but guarded on the line by a front hazard, PLAY SMART is a lay-up with one of the golfer's preferred clubs (profile: favoured clubs plus "more reliable" swap clubs). It must end short of the hazard's near edge and leave at most 60 yd. The margin is shown ("tight" under 10 yd), and ATTACK shows how much the short end of its range clears the hazard's carry. Nothing is called safe.
  - At 163 yd: 7H vs 8I, about 33 left, 7 yd short of the bunker.
  - No preferred club fits: no forced alternative.
- **Tests:** release test 192/192 public (197 with the owner's profile). Rollback: v0.4.1 `d33d53b`.
