# The MCP server

The app is an MCP server at `/mcp`, so Claude (or any MCP client) can work in a distillery the way a person does in the app: ask what's in FV-2, log a reading, approve the agents' drafts, close a month, write an invoice. See D-021.

## Connect

1. In the app, open **Connect** and make a key. It is shown once.
2. Claude Code:
   ```
   claude mcp add --transport http spiritized https://your-domain.com/mcp --header "Authorization: Bearer sk_sp_..."
   ```
3. Claude Desktop, Cursor and others: add the JSON the Connect page shows to the client's MCP config.

Locally the address is `http://localhost:5173/mcp`.

## How it works

- Transport: Streamable HTTP, JSON responses only (no server stream). Protocol versions 2025-06-18, 2025-03-26 and 2024-11-05. Written by hand in `src/app/lib/mcp/server.ts`, so it runs on Workers with no Node transport.
- Auth: `Authorization: Bearer <key>`. A key belongs to one person in one company and acts with that person's role. Only a SHA-256 hash is stored. Removing someone from the team stops their keys at once; revoking a key on the Connect page does the same.
- Tools: `src/app/lib/mcp/tools.ts`. Each calls the same core commands and queries the screens use, so roles, closed months and every other rule apply the same way. Vessels, barrels, products and customers can be named (FV-1, SD-0303, BSW-750) instead of ids.
- After a write the agents look again, as they do in the app. Agents still only draft. Nothing files with TTB, pays or sends email.

## Tools

Read: `get_company`, `whats_where`, `list_barrels`, `get_history`, `get_ledger`, `list_drafts`, `get_month`, `list_invoices`, `list_customers`, `stock_on_hand`, `get_team`.

Floor: `log_reading`, `start_mash`, `record_still_run`, `fill_barrels`, `regauge_barrel`, `dump_barrel`, `move_to_processing`, `record_bottling`, `remove_taxpaid`, `record_loss`, `undo_entry`.

Month: `approve_draft`, `reject_draft`, `close_month`, `mark_filed`, `import_pos_sales`, `add_supplier_invoice`.

Invoices: `add_customer`, `save_invoice`, `issue_invoice`, `mark_invoice_paid`, `void_invoice`.

Setup: `add_facility`, `add_vessel`, `add_barrels`, `move_barrel`, `add_product`, `invite_member`.

## Not yet

- OAuth. claude.ai's custom connectors want OAuth 2.1 sign-in rather than a pasted key; Claude Code, Claude Desktop and most clients take the header today.
- Rate limits per key (harden pass).
