# Discussion log

Dated, append-only. Newest at the bottom.

## 2026-12-01: Church Engagement card revised to client mockup (Claude Code)

Request (client screenshot, relayed by Lorenzo): on county pages, (1) center the church
engagement metrics that have data, and (2) credit the data providers in each metric's hover
text, e.g. "Data provided by: CarePortal and Foster the City."

Done (uncommitted at time of writing; checked on the local dev server, not deployed):
- `src/data/parse-church-engagement.js` now also writes `providers` (state → county → puzzle
  piece → provider names) from the sheet's "Data Provider Name" column. "FTC" is shown as
  "Foster the City"; other names (CarePortal, Promise686, Every Child Oregon) as written.
- `src/data/merge.js` attaches `churchEngagementProviders` to county/region records (unioned
  when counties roll up into regions).
- `src/views/MetricView.js`: available metrics are centered in one row; tooltips show the
  definition plus "Data provided by: …". Missing categories are listed under "Church
  engagement data not available for the following metrics" (3 columns, definitions on hover).
  The old "Source: Church engagement data reported to CAFO…" line was removed, as in the mockup.
