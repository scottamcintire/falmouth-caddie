# Hole 9 — automated check (2026-11-26)

Result: **OK to continue (flags need review)** · 7 pass · 9 flag · 0 stop

| Level | Check | Detail |
|---|---|---|
| PASS | required class: hole |  |
| PASS | required class: green |  |
| PASS | required class: tee |  |
| PASS | required class: fairway |  |
| FLAG | not mapped in source: water | confirm on imagery/course whether it truly does not exist |
| FLAG | not mapped in source: path | confirm on imagery/course whether it truly does not exist |
| PASS | layer source: terrain | lidar (flown 20 Mar - 24 Apr 2021 (leaf-off)); hole area must lie inside the locked grid (tools/terrain.py grid stops if not) |
| FLAG | layer source: trees | illustrative woods from imagery canopy (not surveyed trees); label as illustrative; hole area must lie inside the locked grid (tools/terrain.py grid stops if not) |
| FLAG | tee sets without a mapped tee | Blue, White, Red |
| PASS | green area | 279 m² |
| PASS | centerline ends on the green |  |
| FLAG | tee H09-TE-01 vs scorecard | 376 yd → no card tee within 10 yd |
| FLAG | tee H09-TE-02 vs scorecard | 374 yd → no card tee within 10 yd |
| FLAG | tee H09-TE-03 vs scorecard | 318 yd → no card tee within 10 yd |
| FLAG | features awaiting verification | 7 of 7 |
| FLAG | approved green asset recorded | none |

## Distances from mapped tees (unverified data; for review)

| Tee | Feature | Yards |
|---|---|---|
| H09-TE-01 | green F/C/B | 349 / 360 / 374 |
| H09-TE-01 | H09-BK-01 (green-front-left) | reach 347 · carry 358  (line through hazard) |
| H09-TE-02 | green F/C/B | 319 / 330 / 344 |
| H09-TE-02 | H09-BK-01 (green-front-left) | reach 316 · carry 327  (line through hazard) |
| H09-TE-03 | green F/C/B | 272 / 284 / 298 |
| H09-TE-03 | H09-BK-01 (green-front-left) | reach 267 · carry 280  (line through hazard) |
