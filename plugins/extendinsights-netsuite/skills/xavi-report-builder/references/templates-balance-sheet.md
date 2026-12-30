# Balance Sheet and Trial Balance

Use shared rules and reserved ranges. Inspect the COA for account types and the
retained earnings account; do not assume column positions in Bulk Add output.

## Balance Sheet

Ask for as-of month (`B12`), FY start month (`B9`), and RE account (`B10`). Use
`E13:E16` helpers. At December 2025 with July FY start, `E14` must be July 2025, not
July 2024. A user can change `B12` to another as-of month; subtitle references `E13`.

`B` holds labels, `C` values. Header `C30` references `E13`. Rows:

| Row | Label | Type or arithmetic |
|---|---|---|
| 31 | Cash | Bank |
| 32 | Receivables | AcctRec |
| 33 | Unbilled receivables | UnbilledRec |
| 34 | Other current assets | OthCurrAsset |
| 35 | Deferred expenses | DeferExpense |
| 36 | Total current assets | SUM(C31:C35) |
| 38 | Fixed assets | FixedAsset |
| 39 | Other assets | OthAsset |
| 40 | Total non-current assets | SUM(C38:C39) |
| 42 | Total assets | C36+C40 |
| 44 | Payables | AcctPay |
| 45 | Credit cards | CredCard |
| 46 | Other current liabilities | OthCurrLiab |
| 47 | Deferred revenue | DeferRevenue |
| 48 | Total current liabilities | SUM(C44:C47) |
| 50 | Long-term liabilities | LongTermLiab |
| 52 | Total liabilities | C48+C50 |
| 54 | Equity excluding GL RE | See below |
| 55 | Calculated retained earnings | See below |
| 56 | YTD net income | See below |
| 57 | CTA, where applicable | See below |
| 58 | Total equity | SUM(C54:C57) |
| 60 | Liabilities and equity | C52+C58 |
| 62 | Balance check | C42-C60 |

Type rows use `=XAVI.TYPEBALANCE("Bank",,$E$13,$B$3,$B$4,$B$5,$B$6,$B$8)` with
the relevant type. Seed `C31`. Check COA for types absent from this list and extend
before declaring totals complete. Omit `fromPeriod` (`,,`) on balance-sheet ending
balance calls — supplying `fromPeriod` returns period activity instead of ending
balance.

```excel
C54: =XAVI.TYPEBALANCE("Equity",,$E$13,$B$3,$B$4,$B$5,$B$6,$B$8)-XAVI.BALANCE($B$10,,$E$13,$B$3,$B$4,$B$5,$B$6,$B$8)
C55: =XAVI.RETAINEDEARNINGS($E$13,$B$3,$B$8,$B$6,$B$4,$B$5)
C56: =XAVI.NETINCOME($E$14,$E$13,$B$3,$B$8,$B$6,$B$4,$B$5)
C57: =XAVI.CTA($E$13,$B$3,$B$8)
```

Notice the positional filter order: `RETAINEDEARNINGS` and `NETINCOME` take
`subsidiary, accountingBook, class, department, location` (`$B$3,$B$8,$B$6,$B$4,$B$5`),
and `CTA` takes `(period, subsidiary, accountingBook)` only. When any department,
location, class, custom segments (`B13`), or fields (`B14`) filter is set, add a
visible note beside `C57`:
`"CTA is not filtered by department, location, class, custom segments, or fields"`.

Omit CTA for single-currency scope; verify multi-currency inclusion and calculated
RE treatment against NetSuite. Do not remove an unexplained difference with a plug.
`B10` is required to exclude the GL Retained Earnings account (`TYPEBALANCE("RetainedEarnings",...)`
returns `0` on standard NetSuite accounts). If the RE account or a required formula
is unavailable, leave that component marked incomplete and do not claim the statement
balances. Changing `B10` must update `C54`. Apply the red nonzero conditional format
to `C62`, the actual check cell.

## Trial Balance

Ask for exact From (`B2`) and To/as-of (`B11`) periods and whether zero rows should
be hidden or removed. Store `B2` and `B11` as Excel date serials (first of month,
formatted `mmm-yyyy`); only use text strings when the user's NetSuite account uses
non-calendar custom period names (e.g. 4-4-5), in which case format `@` before
writing. Do not write annual date helpers for this report.

Load the actual COA; include leaf accounts without double counting summary parents.
Row 30 headers: `A` account, `B` name, `C` type, `D` normal debit/credit side,
`E` balance. Rows 31+ contain all included accounts. Format column `A` as `@` text
before writing account numbers.

Income, OthIncome, COGS, Expense, OthExpense:
`=XAVI.BALANCE($A31,$B$2,$B$11,$B$3,$B$4,$B$5,$B$6,$B$8)`.
Balance-sheet types (ending balance — omit `fromPeriod`):
`=XAVI.BALANCE($A31,,$B$11,$B$3,$B$4,$B$5,$B$6,$B$8)`.
Lookups reference `A`, e.g. `=XAVI.NAME($A31)`.

Seed `E31` using its actual type, verify resolution, then fill all remaining account
rows. Count numeric results only for expected account rows; inspect errors separately.
`COUNTA` or a stable count cannot establish completion.

Keep the account listing separate from a financial-statement reconciliation. If
adding a balance-sheet summary, use the RE exclusion/dynamic equity treatment above
with periods adapted to this template. Do not include calculated YTD income again
in a debit/credit total that already includes P&L accounts. Verify XAVI's sign
presentation before computing debit-minus-credit; the normal-side flag alone does
not prove the returned sign convention. For a mid-year From period, distinguish a
period-activity listing from a full-year trial balance and explain reconciliation limits.

Only prune after every account cell resolves and the user opted in. Hide zero rows
by default so changes to filters/periods can reveal activity; explain hidden rows may
need unhiding. Permanent deletion requires explicit selection, deletes in reverse
order, and requires rebuilding/rechecking subtotal references. Numeric zero only;
never remove error/pending cells. Retain a way to regenerate from the full COA.

If the user explicitly asks for the built-in task pane report instead of a Claude
build, see the **Trial Balance Report** and **Balance Sheet** entries in
[report-templates.md](report-templates.md).
