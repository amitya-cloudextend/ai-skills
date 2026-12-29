# A/R and A/P Aging

Requires **XAVI add-in 1.13 or later** (available to every licensed customer). Build
this report directly by default; see [report-templates.md](report-templates.md) for
the optional built-in task pane alternative if the user asks for it.

## Inputs and helpers

Ask for aging type (`AR` for customers or `AP` for vendors), entity list (NetSuite's
numeric internal IDs — `customer.id` for AR or `vendor.id` for AP — and display names,
obtained from the user, an existing sheet, or a SuiteQL / Saved Search pull; never
invent IDs and never pass NetSuite's free-text `entityid` "Customer ID" / "Vendor ID"
or display name into `XAVI.AGING`), as-of date (`B12`, defaults to today),
optional `ageAsOf` date (defaults to `today`, matching NetSuite and XAVI's built-in
Aging report — whenever the user specifies a historical `B12` date, explicitly ask
whether to age open balances as of `today` [NetSuite default] or as of `B12`
[point-in-time historical snapshot], and note the chosen `E14` setting in the report
summary/README), `agingBasis` (`dueDate` default, or `transactionDate`), and bucket
ranges (standard `current`, `1-30`, `31-60`, `61-90`, `90+`, `total` or custom day
ranges such as `0-15`, `121+`).

Use the shared reserved layout (`A2:B14`):
- `B3:B6` = Subsidiary, Department, Location, Class; `B8` = Accounting Book (optional)
- `B12` = As-of date (Excel date serial preferred; blank defaults `E13` to `"today"`; `YYYY-MM-DD` or `"today"` also accepted if typed explicitly)
- `B13:B14` = Custom Segments / Fields (omit from formulas unless requested)
- `D13:E16` helpers:
  - `D13`: `As-of date` | `E13` (formula): `=IF($B$12="","today",$B$12)`
  - `D14`: `Age as of` | `E14`:
    - Default (NetSuite / built-in XAVI parity — format as `@` text before writing via `.values`): `today`
    - Historical bucket measurement (when the user chooses to age as of `B12` — General format formula so `E14` stays in sync if `B12` changes later, locale-safe without `TEXT` date tokens): `=IF(OR($B$12="",LOWER($B$12)="today"),"today",IF(ISNUMBER($B$12),YEAR($B$12)&"-"&RIGHT("0"&MONTH($B$12),2)&"-"&RIGHT("0"&DAY($B$12),2),$B$12))`
  - `D15`: `Aging basis` | `E15` (plain text via `.values`): `dueDate` (or `transactionDate`)
  - `D16`: `Recon period` | `E16` (formula): `=IF(OR($B$12="",LOWER($B$12)="today"),DATE(YEAR(TODAY()),MONTH(TODAY()),1),IF(ISNUMBER($B$12),DATE(YEAR($B$12),MONTH($B$12),1),DATE(VALUE(LEFT($B$12,4)),VALUE(MID($B$12,6,2)),1)))`

## Layout

Headers on row 30; entity rows start on row 31. Format column `A` as `@` text before
writing numeric internal IDs.

| Column | Header | Contents |
|---|---|---|
| A | Entity ID | NetSuite numeric internal ID (`customer.id` for AR or `vendor.id` for AP — not `entityid` or name), stored as text |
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
If `XAVI.AGING` returns `#VALUE!` or `#NAME?` on first use, follow the 1.13+ version
check and reload step in [formulas.md](formulas.md). Note that **Drill Down** works
on `BALANCE`, `BALANCECURRENCY`, and `TYPEBALANCE` only — not `AGING`. Reconcile total
AR/AP against `=XAVI.TYPEBALANCE("AcctRec",,$E$16,$B$3,$B$4,$B$5,$B$6,$B$8)` (or
`"AcctPay"` for AP) using helper cell `$E$16` — never pass `"today"`, raw ISO text,
or an inline `TODAY()` expression directly into `TYPEBALANCE` (for non-calendar
NetSuite calendars, pass the matching NetSuite period name instead). Note that a
mid-month `B12` cuts off `XAVI.AGING` on that day while `TYPEBALANCE` reflects the
full accounting period, so later same-month transactions cause a normal difference.
Disclose any unincluded entities or open credits.
