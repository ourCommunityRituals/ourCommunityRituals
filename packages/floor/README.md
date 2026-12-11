# @ocr/floor

The one count floor for every OCR product. Numbers in, numbers out.

- A count under 5 is withheld (`applyCountFloor`, the exact gate).
- From 5 up, a published count is rounded down to a multiple of 5 (`publishCount`, `roundForPublish`).
- A total beside its parts drops the small parts before it sums (`floorTotalOfParts`).
- `COUNT_FLOOR` is the one place K lives. OSE's `CORRIDOR_MAP_MIN_COUNT` and OW's `COUNT_FLOOR` become re-exports of it.

Rules: invariant 2 (under-5 floor, no exceptions); owner rulings 2026-11-16 (lists withheld under the floor) and 2026-11-18 (rounding down to a multiple of 5).

What stays in each app on purpose: OSE's `floorRows`, `flooredRatePct` and the nested-count functions; OW's `dropSubFloorRows` and text helpers. They differ because their rows differ.

Test list: Bloodraven's `team/plans/count-floor-package-tests.md`. The parity, one-K and no-local-copy tests (7, 8, 10) live in each app and run in that app's CI.
