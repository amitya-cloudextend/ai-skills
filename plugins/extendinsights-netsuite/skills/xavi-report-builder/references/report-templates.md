# Report index

Read `_conventions.md` and `rules.md`, then the one applicable report file. Load
`office-js-notes.md` before using Office.js and `readme-worksheet.md` before
documenting the result.

| Request | File |
|---|---|
| Summary P&L / CFO Flash / year-over-year / detailed income statement | [Income statements](templates-income-statement.md) |
| Balance Sheet / Trial Balance | [Balance and trial balances](templates-balance-sheet.md) |
| Budget vs. Actual | [Budget comparisons](templates-budget.md) |
| Cash flow statement | [Cash flow draft](templates-cashflow.md) |
| Subsidiary comparison / executive dashboard | [Dashboard and subsidiary comparison](templates-dashboard.md) |
| A/R Aging / A/P Aging by customer or vendor | [Aging reports](templates-aging.md) |
| Transaction-level data, open invoices, lists, SuiteQL, Saved Searches | [SuiteQL and Saved Searches](queries-and-searches.md) |

For a custom report, identify its period, account scope, filters, and reconciliation
before adapting a template. A report requiring unavailable source data remains a
draft; do not manufacture accounts, financial values, or verification.

## Built-in task pane reports (reference only)

Claude builds standard reports directly by default. Point users to the built-in
**Quick Start → Reports** task pane routes only when they ask for the task pane
option (never deny they exist):

| Built-in report | Task pane path | Notes |
|---|---|---|
| Income Statement | Quick Start → Reports → Income Statement | Fiscal year picker and Compare periods option |
| Balance Sheet | Quick Start → Reports → Balance Sheet | Supports Compare periods |
| CFO Flash Report | Quick Start → Reports → CFO Flash Report | Summary P&L layout |
| Trial Balance Report | Quick Start → Reports → Trial Balance Report | Account-level trial balance |
| Cash Flow Statement | Quick Start → Reports → Cash Flow Statement | Built-in cash flow layout |
| A/R Aging / A/P Aging | Quick Start → Reports → A/R Aging / A/P Aging | Customer/vendor aging |
| Budget Report / Budget vs Actual | Quick Start → Reports → Budget Report / Budget vs Actual | Defaults to NetSuite budget category |
| SuiteQL / Saved Searches | Home → SuiteQL / Home → Saved Searches | Downloads data into a new Excel Table at `A1` |

Other helpful task pane screens: **Getting Started Guide** (onboarding walkthrough),
**Dimension Filters** (select subsidiary/dept/location/class values), **Bulk Add GL
and Periods** (insert chart of accounts and NetSuite period names).
