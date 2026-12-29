# SuiteQL queries and Saved Searches

Load this file only when a user asks for transaction-level detail, record lists, or
custom NetSuite pulls that XAVI balance formulas cannot return (for example: open
invoices, vendor bills, journal lines, customer/vendor lists, or an existing NetSuite
saved search).

## Routing: Saved Searches vs. SuiteQL

Both live as cards on the XAVI task pane **Home** screen:

| Need | Task pane path | When to choose |
|---|---|---|
| Existing NetSuite report or list | **Home → Saved Searches** | A NetSuite saved search already exists for this data |
| New ad-hoc query or custom join | **Home → SuiteQL** | No saved search exists, or the user wants custom columns, filters, or SQL logic |

Do not invent XAVI formulas to fetch individual transactions or entity lists — route
the user to **Home → Saved Searches** or **Home → SuiteQL**.

## SuiteQL drafting workflow

1. Point the user to **Home → SuiteQL** in the XAVI task pane and briefly explain why
   SuiteQL fits their request.
2. Ask as a follow-up whether they would like you to draft a SuiteQL query for them.
3. **Draft a query only after they say yes.** Clearly note that the skill does not
   run SuiteQL directly — the user pastes and runs the query inside the task pane
   **SuiteQL** screen, and should verify table/column names against their NetSuite
   account before relying on the output.

## How downloaded data lands in Excel

When the user runs a query in **Home → SuiteQL** or downloads a search in
**Home → Saved Searches**, XAVI:
- Creates a **new worksheet** named after the query or saved search (subsequent
  refreshes reuse that existing worksheet and table).
- Writes the result into a **formatted Excel Table starting at cell `A1`** with
  banded rows, filter headers, and NetSuite column/date formatting.

Once the table lands in Excel, Claude can reference that table's columns for
downstream summaries, pivot tables, or entity lists. For an `XAVI.AGING` report, pull
NetSuite's numeric internal ID (`id`) alongside the display name — e.g.,
`SELECT id, entityid, companyname FROM customer` (or `FROM vendor` for AP) — and pass
`id`, never `entityid` or the name, into `XAVI.AGING`.
