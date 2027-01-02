# Public Website - Gameweek Publication and Captain Selections

## 1. Document Control

- Project: FPL League
- Section: 11.6 - Public Website Enhancements
- Date: 2027-01-02
- Environment: Development
- Status: Implementation and acceptance complete
- Production deployment: Outstanding

## 2. Purpose

Enhance the public website to display original captain and
vice-captain selections following the gameweek deadline,
without requiring final gameweek results to be available.

Maintain the integrity of league standings, competition
periods, prize calculations and historical results.

## 3. Implementation Baseline

Repository development branch baselines:

| Repository | Commit |
|---|---|
| Backend | 82cc33b |
| Admin | e490e36 |
| Public | 6082daf |

The backend and administrator early selections workflows
were accepted before the public website enhancements.

Live GW19 early selections were imported successfully
and repeat import acceptance was completed.

## 4. API Integration

The public website continues to use the same-origin API:

    /api/v1/public

The active season and combined season data endpoints
provide the application data.

The combined response includes:

- Season metadata.
- Active players.
- Gameweek publication metadata.
- Original captain and vice-captain selections.
- Final gameweek scores.
- Competition periods.
- Player chip usage.
- Chip availability windows.

Original selections and final scores are maintained
as separate application data collections.

Selection mapping validates required identifiers,
captain names, vice-captain names and record uniqueness.

Invalid combined responses are rejected before replacing
previously loaded application data.

## 5. Gameweek Publication Rules

### 5.1 Pending

Pending gameweeks may display imported original captain
and vice-captain selections and recorded chip usage.

Final scores, gameweek rankings, captain points and
gameweek performance highlights are not published.

Missing results are displayed as unavailable rather
than represented as zero-point performances.

### 5.2 Legacy

Finished legacy gameweeks remain eligible for standings,
competition periods and prize calculations.

Existing effective captain information is retained.

Original captain and vice-captain information is displayed
where available. Missing selections are not fabricated.

### 5.3 Published

Published results are eligible only when:

- results_status is published.
- finished is true.
- data_checked is true.

Pending, unknown and unconfirmed publication states
are excluded from final scoring calculations.

## 6. Captain and Vice-Captain Presentation

The Gameweek Results table retains its existing layout
with an additional Vice-Captain column.

Original selections are displayed independently of
the final effective captain.

When the original captain remains effective, captain
points are displayed alongside that captain.

When the vice-captain becomes effective, captain points
and the [C] indicator appear alongside the vice-captain.

Where the effective captain cannot be matched to either
original selection, the effective captain is explicitly
identified.

Legacy captain information remains available where
original selection records do not exist.

Triple Captain annotations are retained without
unnecessary duplication.

## 7. Chip Usage

Existing gameweek chip and season chip usage presentation
is retained.

Early imported chips are displayed without provisional
labels, as agreed with the project owner.

The existing chip availability and allocation rules
remain unchanged.

Both configured chip sets continue to be supported.

## 8. Scoring and Competition Safeguards

Only eligible published or finished legacy gameweeks
contribute to:

- Overall league standings.
- Cumulative gameweek standings.
- Gameweek performance highlights.
- Competition period totals.
- Competition period wins.
- Highest gameweek prize calculations.
- Mystery captain prize calculations.

Existing gross points, transfer deductions, net points,
manual adjustments and league points are retained.

The season heading reflects the current gameweek.

The overall league heading reflects the latest eligible
published gameweek.

Competition periods are completed only when every
gameweek in the period has eligible final results.

Advancing the current gameweek through an early
selections import cannot prematurely complete a period.

Where multiple started periods remain incomplete,
the earliest incomplete period receives current-period
presentation priority.

The final competition period can complete when GW38
results are published without requiring a subsequent
gameweek.

Existing competition period construction and prize
allocation rules are retained.

## 9. Responsive Presentation

Gameweek publication status is displayed using:

- Amber: pending final results.
- Green: final results published.
- Grey: historical results.

Pending gameweeks explain the latest published
gameweek included in overall standings.

The gameweek table retains horizontal scrolling and
sticky player identification on mobile devices.

Captain and vice-captain column widths accommodate
the additional selection information.

Desktop and mobile browser acceptance was completed,
including a 390 x 844 mobile viewport.

Historical season navigation and competition displays
were also accepted.

## 10. Browser Asset Versioning

Modified browser assets were incremented to version 1.5:

- css/style.css
- js/data.js
- js/utils.js
- js/app.js
- js/gameweeks.js

All 13 affected HTML asset references were updated.

Unmodified API, history and rules JavaScript files
retain their existing asset versions.

## 11. Automated Regression Acceptance

| Test suite | Passed |
|---|---:|
| Chip allocation | 15/15 |
| Period publication | 18/18 |
| Prize calculations | 29/29 |
| Public API data mapping | 24/24 |
| Public scoring and presentation | 46/46 |
| Total | 132/132 |

All seven application JavaScript files and five
regression test files passed Node.js syntax validation.

The period publication test harness isolates application
startup from calculation testing.

Automated regression coverage increased from 53 to
132 checks during Section 11.6.

## 12. Live API Acceptance

All 30 live API acceptance checks were satisfied across
the initial validation and subsequent diagnostic run.

The initial PowerShell validation reported three
discrepancies relating to season identification and
standalone endpoint comparisons.

Diagnostic validation confirmed:

- The season code is 2026-27.
- The season display name is 2026/27.
- All 26 combined and standalone selection records match.
- All 45 combined and standalone chip records match.
- Explicit UTF-8 decoding preserves Unicode player names.

No application or database corrections were required.

The initial validation script discrepancies were
resolved through corrected inspection and comparison.

## 13. Development Data Baseline

The following baseline was confirmed on 2027-01-02.

| Item | Value |
|---|---|
| Active season ID | 8 |
| Season code | 2026-27 |
| Season display name | 2026/27 |
| Current gameweek | 19 |
| Active players | 13 |
| Total gameweeks | 38 |
| Legacy gameweeks | 17 |
| Published gameweeks | 1 |
| Pending gameweeks | 20 |
| Final score records | 234 |
| Original selection records | 26 |
| Player chip records | 45 |
| Latest published results | GW18 |
| GW18 final scores | 13 |
| GW18 original selections | 13 |
| GW19 original selections | 13 |
| GW19 final scores | 0 |
| GW19 chip records | 2 |

GW19 early chip usage:

- Craig: Free Hit.
- Taz: Bench Boost.

Final score and captain import timestamps:

    2027-01-01T14:36:27.538871Z

GW19 selections import timestamp:

    2027-01-02T07:57:01.469036Z

GW19 final results import timestamp remains null.

This baseline is retained for comparison during the
historical captain and vice-captain backfill.

The final live API checks validate exposed API data.
They do not constitute a new independent PostgreSQL
checksum verification.

## 14. Browser Acceptance

The following browser scenarios were accepted:

- GW19 pending results with original selections.
- GW19 early chip usage.
- GW18 published results.
- GW17 historical results.
- Navigation between publication states.
- Captain and vice-captain presentation.
- Overall standings through GW18.
- Season chip usage.
- Competition period standings and prize leaders.
- Mobile horizontal table scrolling.
- Historical season and period navigation.

No unexpected browser console errors were reported.

## 15. Environment Verification

Development configuration:

| Setting | Value |
|---|---|
| APP_ENV | development |
| APP_DEBUG | false |
| DB_NAME | fpl_league_dev |
| API_HOST | 127.0.0.1 |
| API_PORT | 8010 |
| AUTH_COOKIE_SECURE | false |

The development API listener was verified on
127.0.0.1:8010.

Configuration was inspected using a separate development
Python process.

Backend and admin repositories remained clean and
synchronised with their development branches.

Production services were confirmed running:

- Cloudflared.
- FPLLeague-API.
- FPLLeague-Web.

No production deployment or database modification was
performed during the public website implementation.

## 16. Deployment Considerations

The public website enhancements depend on the backend
publication metadata and original selections API contract.

Database migrations 014 and 015 and the compatible
backend implementation must be available before the
enhanced public website is deployed.

The administrator and public website releases must
remain compatible with the deployed backend.

Deployment must follow the existing approved production
migration, verification and rollback procedures.

The public development branch must not be merged or
deployed independently of the coordinated release.

## 17. Outstanding Actions

### 17.1 Historical Captain and Vice-Captain Backfill

Section 11.7 will investigate and implement a controlled
historical backfill for GW1 through GW17.

The backfill must preserve existing scores, effective
captains, captain points, chips, publication states,
competition standings and prize calculations.

Historical selection availability must be verified
against the official FPL API.

Development acceptance and repeat-import safety must
be demonstrated before production implementation.

### 17.2 Historical Season Selector

The existing historical season selector uses season
identifier comparisons that may be unreliable with
non-contiguous season IDs.

Current historical browser acceptance passed.

This existing implementation weakness is deferred
for a separate maintenance review.

### 17.3 Administrator Import Summary

The initial early selections import summary can show
the database gameweek before advancement.

Clearer before-and-after gameweek labelling is a
potential future presentation improvement.

### 17.4 Production Release

Production deployment remains outstanding.

The coordinated release will be addressed after the
historical backfill and associated acceptance.

## 18. Acceptance Conclusion

Section 11.6 public website implementation and functional
acceptance are complete.

- Automated regression checks: 132/132.
- JavaScript syntax checks: 12/12.
- Live API checks: 30/30.
- Desktop browser acceptance: PASS.
- Mobile browser acceptance: PASS.
- Historical compatibility: PASS.
- Development configuration verification: PASS.
- Production service status verification: PASS.

No outstanding functional failures were identified
within the accepted Section 11.6 scope.

Git publication and final server backup are completed
as separate section closeout activities.
