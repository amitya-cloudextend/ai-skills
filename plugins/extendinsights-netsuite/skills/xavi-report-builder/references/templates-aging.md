# A/R and A/P Aging

Requires **XAVI add-in 1.13 or later** (available to every licensed customer). Build
this report directly by default; point to **Quick Start → Reports → A/R Aging** or
**A/P Aging** only if the user asks for the built-in task pane report.

## Inputs and helpers

Ask for aging type (`AR` for customers or `AP` for vendors), entity list (customer or
vendor IDs and display names — obtain from the user, an existing sheet, or a SuiteQL /
Saved Search pull; never invent entity IDs), as-of date (`B12`, defaults to today),
optional `ageAsOf` date (defaults to today), `agingBasis` (`dueDate` default, or
`transactionDate`), and bucket ranges (standard `current`, `1-30`, `31-60`, `61-90`,
`90+`, `total` or custom day ranges such as `0-15`, `121+`).

Use the shared reserved layout (`A2:B14`):
- `B3:B6` = Subsidiary, Department, Location, Class; `B8` = Accounting Book (optional)
- `B12` = As-of date (`YYYY-MM-DD`, Excel date serial, or `"today"`)
- `B13:B14` = Custom Segments / Fields (omit from formulas unless requested)
- `D13:E15` helpers:
  - `D13`: `As-of date` | `E13` (formula): `=IF($B$12="","today",$B$12)`
  - `D14`: `Age as of` | `E14` (plain text via `.values`): `today` (or ISO date `YYYY-MM-DD` if the user requests historical bucket measurement)
  - `D15`: `Aging basis` | `E15` (plain text via `.values`): `dueDate` (or `transactionDate`)

## Layout

Headers on row 30; entity rows start on row 31. Format column `A` as `@` text before
writing entity IDs.

| Column | Header | Contents |
|---|---|---|
| A | Entity ID | Customer ID (AR) or Vendor ID (AP), stored as text |
| B | Name | Customer or vendor display name |
| C | Current | `XAVI.AGING(..., "current", ...)` |
| D | 1–30 | `XAVI.AGING(..., "1-30", ...)` |
| E | 31–60 | `XAVI.AGING(..., "31-60", ...)` |
| F | 61–90 | `XAVI.AGING(..., "61-90", ...)` |
| G | 90+ | `XAVI.AGING(..., "90+", ...)` |
| H | Total | `XAVI.AGING(..., "total", ...)` (or `SUM(C:G)` reconciled against `"total"`) |

Generate bucket formulas from one map (omitting args 12–13 `customSegment`/`fields`
unless the user requested them):

```javascript
const agingBuckets = ['current', '1-30', '31-60', '61-90', '90+', 'total'];
const agingFormula = (type, row, bucket) =>
  `=XAVI.AGING("${type}",$A${row},"${bucket}",$E$13,$E$14,$E$15,$B$3,$B$4,$B$5,$B$6,$B$8)`;
// Example row 31 AR fill across C31:H31:
sheet.getRange('C31:H31').formulas = [agingBuckets.map(b => agingFormula('AR', 31, b))];
```

Add a **Total** row below the last entity using `SUM` per bucket column, plus a
check row comparing `SUM(C..G)` to `H` (`total`) per entity or at the grand total.

## Verification and notes

Seed `C31` first and confirm numeric resolution before bulk filling the entity list.
If `XAVI.AGING` returns `#VALUE!` or `#NAME?` on first use, check the XAVI add-in
version (bottom of the left Main Menu drawer — requires `1.13+`) and reload the
add-in. Note that **Drill Down** works on `BALANCE`, `BALANCECURRENCY`, and
`TYPEBALANCE` only — not `AGING`. Reconcile total AR/AP against `TYPEBALANCE("AcctRec",,...)` or
`TYPEBALANCE("AcctPay",,...)` using an accounting-period date or NetSuite period name
(not `"today"` — when `B12` is blank, use `DATE(YEAR(TODAY()),MONTH(TODAY()),1)` for
the `TYPEBALANCE` check), and disclose any unincluded entities or open credits.
