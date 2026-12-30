# Cash flow draft — indirect method

A balance-delta worksheet is a starting point, not a complete cash flow statement.
Account balances alone cannot distinguish cash movements from depreciation,
noncash acquisitions, disposals, reclassifications, or FX. Ask whether the user has
NetSuite cash-flow details or adjustment schedules to reconcile those items.
Do not promise that balance deltas match cash flows even in single-currency entities.

Use shared `B2` fiscal start year and `B9` FY month; annual `D3:O3` dates. In the
reserved `D13:E16` block, Cash Flow defines its own labels in `D13:D15`:
- `D13`: `FY end` | `E13`: `=O3`
- `D14`: `FY start` | `E14`: `=D3`
- `D15`: `Prior FY end` | `E15`: `=EDATE(E14,-1)`

These occupy no report-label cells. For partial-year reports obtain explicit
boundaries and label them accordingly.

`B` labels, `C` amounts; header row 30. Seed Net Income `C31` using `NETINCOME`'s
positional filter order (`subsidiary, accountingBook, class, department, location`):
`=XAVI.NETINCOME($E$14,$E$13,$B$3,$B$8,$B$6,$B$4,$B$5)`.

For working-capital, investing, and financing balance movements, use a single ranged
`TYPEBALANCE` call with `fromPeriod` (`$E$14`) and `toPeriod` (`$E$13`) — supplying
`fromPeriod` returns period activity using Cash Flow consolidation FX rates:
- **Asset increase = cash outflow (negate):**
  `=-XAVI.TYPEBALANCE("AcctRec",$E$14,$E$13,$B$3,$B$4,$B$5,$B$6,$B$8)`
- **Liability/equity increase = cash inflow (positive):**
  `=XAVI.TYPEBALANCE("AcctPay",$E$14,$E$13,$B$3,$B$4,$B$5,$B$6,$B$8)`

For Beginning Cash (`E15`) and Actual Ending Cash (`E13`), omit `fromPeriod` (`,,`)
so `TYPEBALANCE` returns cumulative ending Bank balances:
`=XAVI.TYPEBALANCE("Bank",,$E$15,$B$3,$B$4,$B$5,$B$6,$B$8)` and
`=XAVI.TYPEBALANCE("Bank",,$E$13,$B$3,$B$4,$B$5,$B$6,$B$8)`.

| Rows | Section |
|---|---|
| 31 | Net income |
| 32 | Verified noncash operating adjustments (with schedule references) |
| 33–40 | Movements: `AcctRec`, `UnbilledRec`, `OthCurrAsset`, `DeferExpense` (negated); `AcctPay`, `CredCard`, `DeferRevenue`, `OthCurrLiab` (positive) |
| 41 | Operating cash draft = `SUM(C31:C40)` |
| 43–44 | `FixedAsset` / `OthAsset` ranged movements (negated), adjusted for noncash movements |
| 45 | Investing cash draft = `SUM(C43:C44)` |
| 47–48 | `LongTermLiab` / `Equity` ranged movements, adjusted to actual cash financing transactions |
| 49 | Financing cash draft = `SUM(C47:C48)` |
| 51 | Verified FX effect on cash from source schedule, if applicable |
| 52 | Explained net cash change = `C41+C45+C49+C51` |
| 54 | Beginning Bank balance (`E15`, `fromPeriod` empty) |
| 55 | Explained ending cash = `C54+C52` |
| 56 | Actual ending Bank balance (`E13`, `fromPeriod` empty) |
| 57 | Unreconciled difference = `C56-C55` |

Leave missing required adjustments clearly marked pending, not silently zero.
Do not label row 57 FX: it may reflect missing accounts, noncash movements, or errors.
Do not add that residual into row 52 or 55 to force a zero check. For verified
no-FX scope, row 51 may be zero with the assumption documented.

Equity delta alone is not proof of cash financing. Separate contributions,
distributions, retained earnings, and translation movements using source details.
CTA measures net-asset translation and cannot substitute for FX on cash.
Reconcile category coverage and cash totals to NetSuite, using consistent filters
and book for every call. Format row 57 red if nonzero. Document the draft status,
adjustments, unresolved differences, and source verification in README and notes.

If the user explicitly asks for the built-in task pane report instead of a Claude
build, see the **Cash Flow Statement** entry in [report-templates.md](report-templates.md).
