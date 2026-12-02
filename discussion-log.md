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

Pre-push review (independent Codex verifier, local build of e4b356fb): FAIL on one Major. On a
375×812 phone, a church metric tooltip opened near the bottom of the screen pushed the new
"Data provided by" line below the fold (Fulton County, GA, Care Sharing). Fix: church tooltips
open above the label when there isn't room below in the viewport. All other checks passed
(centering, provider names reconciled with the workbook, region roll-ups, no regressions).

Replay of a4dbc3ac: the bottom-of-screen case passed; one Minor remained (an open tooltip
placed above its label kept that placement while the user scrolled, so it could slide off the
top). Fix: while a tooltip is open it re-checks its placement on scroll and resize. Also noted
(pre-existing, not changed): the red "Some data is missing for your county" link says "county"
on region pages such as Washington Region 4.

Replay of 2e07f092 (independent Codex verifier, exact local build): all checks PASS, including
both phone tooltip cases. Verdict UNVERIFIED (NEEDS_PREVIEW) only because the project has no
preview deployment (Vercel deploys production from main). Pre-existing Minors noted, not
changed: Escape doesn't dismiss a focused tooltip; "your county" wording on region pages;
15 workbook geography names don't match a metrics record (e.g. "sheyboygan, WI").
Evidence (private, outside Git): /Users/lbarberiscanoni/.claude/private/pre-push-review/foster-care-app-20261202T051334Z
Status: pushed to main 2026-12-01 (see next line).
2026-12-01: Lorenzo approved pushing to main with a live check right after, knowing the review
verdict was UNVERIFIED (NEEDS_PREVIEW) only for lack of a preview deployment.
