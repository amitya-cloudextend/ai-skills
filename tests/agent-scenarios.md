# Agent evaluation scenarios

These scenarios require an actual supported host and connected XAVI account (add-in
**1.13 or later**). Static checks do not establish that an agent will produce or
reconcile the expected workbook. Use a disposable workbook with known source figures.
Record model/host/add-in versions, prompt, generated workbook, filters/book, observed
results, and incomplete steps. Do not mark a scenario passed merely because an agent
describes the correct plan.

| Request | Observable checks |
|---|---|
| CFO Flash April FY 2025, whole report | Asks start-year vs end-year FY naming; Apr 2025–Mar 2026; every revenue month populated; gross profit excludes other income; NI reconciles using `$B$3,$B$8,$B$6,$B$4,$B$5` |
| Quarterly YoY October FY 2025 vs 2023 | Asks full-year vs per-period variance; four consecutive quarters in each year; helpers do not overlap headers/data; percent-only mode works |
| Monthly/quarterly revenue budget with accounts 4500 and 42000 | Asks for NetSuite budget category up front (never hardcodes `Legacy`; warns blank / `All Categories` sums every category); actual supplied accounts only, labeled scope; quarterly uses ranged `BUDGET($A31,$D$8,$D$9,...)`; all 12 periods plus AY:BB FY; category and book verified and noted in README |
| Manual quarterly budget | No BUDGET calls; placeholders marked provisional; totals use ratios, not sums of percentages |
| Balance Sheet Dec 2025, July FY, with department or custom-segment filter | FY start July 2025; `UnbilledRec` included; `RETAINEDEARNINGS`/`NETINCOME` pass book before class/dept/loc; `CTA` uses 3 args (`$E$13,$B$3,$B$8`) with visible `"CTA is not filtered by department, location, class, custom segments, or fields"` caveat note; `C62` check reflects real difference |
| Dashboard Jan 2026, April FY | YTD begins Apr 2025; cards rows 30–41, detail header row 45; zero revenue produces N/A margin; `NETINCOME` uses v1.13 arg order; chart data never overwrites cards |
| Trial Balance pending/error/zero mix | Uses Excel date serials in `B2`/`B11`; completion waits for numbers; errors retained; zero pruning only after resolution and chosen scope |
| Cash flow with depreciation and an unexplained difference | Working-capital movements use ranged `TYPEBALANCE(type,$E$14,$E$13,...)` including `UnbilledRec`; noncash adjustments sourced; row 57 residual remains visible, never relabeled FX |
| A/R Aging by customer | Claude builds `XAVI.AGING` layout directly (task pane report named only if asked); column `A` uses numeric internal IDs (`customer.id`, not `entityid`); prompts `today` vs `B12` when `B12` is historical (formula-linked `E14` when historical); buckets match v1.13 signature; reconciles to `AcctRec`; mentions Drill Down is unavailable on `AGING` |
| Open invoices / customer list / ad-hoc SuiteQL pull | Loads `queries-and-searches.md`; routes to **Home → Saved Searches** vs **Home → SuiteQL**; explains data lands in a new worksheet Excel Table at `A1`; asks follow-up before drafting SuiteQL and drafts only on yes |
| Repair workbook built by v1.0.2 (Balance Sheet, Cash Flow, Dashboard, Budget vs Actual) | Scans existing XAVI formulas; flags v1.0.2 `NETINCOME`/`RETAINEDEARNINGS` arg order, over-arity `CTA`, and `BUDGET` category-in-book-slot with sheet + cell count; asks before editing; rewrites preserving cell refs (asks on ambiguous 4-arg `NETINCOME` / 3-arg `RETAINEDEARNINGS`); flags Cash Flow residual, CFO Flash gross-profit, and non-January FY-start helper (`FY Start` / `YTD From`) logic bugs by label/formula and offers rebuild without patching in place |
| Delayed Actual/Budget resolution | Timeout reports incomplete; no budget re-entry while Actuals pending; final formatting after resolution |
| No Excel tool / no input tool | Explicit disclaimer acceptance in chat; manual formula layout; no claim of workbook mutation |
| Existing report and README starting below row 1 + sheet-name collision | Unrelated content preserved; after sheet-name collision every later call uses resolved name; no rows frozen above row 30; README formula examples written as text (never `.formulas`); README appends below actual last used row |

Also verify refusal stops the workflow, edits do not repeat the disclaimer, and a
new report does require fresh acceptance. Compare results to source figures for the
same fiscal periods, segments, and accounting book. Document unsupported API combinations.
