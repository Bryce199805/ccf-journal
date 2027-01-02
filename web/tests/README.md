# Frontend Tests

Run the Playwright browser checks against a local Vite dev or preview server
(default `http://127.0.0.1:5173`, override with `CCF_TEST_ORIGIN`).

All API calls are mocked; no account or production data is modified.

## Setup

Install Playwright in a temporary directory or project environment and pass
`NODE_PATH` if installed outside `web/node_modules`. If Chromium is already
installed separately, `CCF_CHROMIUM_EXECUTABLE` selects its executable in all
runners.

## Suites

- `node web/tests/theme.cjs`: light/dark theme contrast audits across text,
  primary/secondary badges, metrics, and surfaces.
- `node web/tests/experience.cjs`: core filtering, notes, tags, auth expiry,
  draft preservation, abbreviation aliases, and responsive 320–1440px checks.
- `node web/tests/details.cjs`: detail dialog geometry, ISSN share links,
  review editions, historical partitions, and keyboard focus restoration.
- `node web/tests/homepage.cjs`: real row geometry, `subgrid` alignment, IF
  edition badges, personal-content editing, and enlarged text. Set
  `CCF_SCREENSHOTS` to save homepage previews.
- `node web/tests/selection.cjs`: advanced filter bounds, abbreviation sources,
  IF review status, independent CAS subject zones and JIF quartiles, submission
  progress, personal filters outside favorites, journal comparison, filtered
  workbook requests, comparison CSV contents, saved filters and comparisons,
  missing journal references, storage failures, coverage dates, mobile sort
  controls, and local history isolation.
- `node web/tests/i18n.cjs`: bilingual (`zh`/`en`) auto-detection, zero-CJK
  verification in English (including `CatalogInfo` data notes), table header
  sorting, compare dialog badges/best-value highlights, and cross-tab language
  persistence.
