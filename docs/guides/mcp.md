# The MCP server

The app is an MCP server at `/mcp`, so Claude (or any MCP client) can work in a distillery the way a person does in the app: ask what's in FV-2, log a reading, approve the agents' drafts, close a month, write an invoice. See D-021.

## Connect

The easy way is sign-in (OAuth). No key to copy.

1. In the app, open **Connect** and copy the address (`https://your-domain.com/mcp`).
2. **Claude** (claude.ai, desktop, phone): Settings → Connectors → Add custom connector, paste the address, click Connect.
   **ChatGPT**: Settings → Apps & Connectors → Create (developer mode under Advanced if Create is missing), paste the address, pick OAuth.
   **Claude Code**: `claude mcp add --transport http proofline https://your-domain.com/mcp`, then `/mcp` to sign in.
3. The assistant opens Proofline's sign-in, then a consent screen where the person picks the company. Approve, and it's connected.

Claude and ChatGPT reach the server from their own servers, so this needs a deployed address; `localhost` only works for Claude Code and local tools.

For a client that can't sign in, make an API key under **Connect → API keys** and send it as `Authorization: Bearer sk_sp_...`.

## OAuth details

- Discovery: a 401 from `/mcp` carries `WWW-Authenticate: Bearer resource_metadata=".../.well-known/oauth-protected-resource/mcp"` (RFC 9728). `/.well-known/oauth-authorization-server` lists the endpoints (RFC 8414).
- `/oauth/register`: dynamic client registration (RFC 7591), public clients only. Redirects must be https or http on localhost.
- `/oauth/authorize`: the person signs in (Google or email code), picks one of their companies and allows. Authorization code with PKCE S256 only; codes last ten minutes and work once.
- `/oauth/token`: `authorization_code` and `refresh_token`. Access tokens last an hour; refresh tokens 90 days and rotate on every use. Reusing an old refresh token ends that connection.
- Only SHA-256 hashes of codes and tokens are stored. **Connect → Connected apps** lists each connection with Disconnect.
- Not yet: Client ID Metadata Documents (the newer alternative to registration), scopes finer than "everything your role allows".

## How it works

- Transport: Streamable HTTP, JSON responses only (no server stream). Protocol versions 2025-06-18, 2025-03-26 and 2024-11-05. Written by hand in `src/app/lib/mcp/server.ts`, so it runs on Workers with no Node transport.
- Auth: `Authorization: Bearer <token>`, an OAuth access token or an API key. Either belongs to one person in one company and acts with that person's role. Only a SHA-256 hash is stored. Removing someone from the team stops their keys at once; revoking a key on the Connect page does the same.
- Tools: `src/app/lib/mcp/tools.ts`. Each calls the same core commands and queries the screens use, so roles, closed months and every other rule apply the same way. Vessels, barrels, products and customers can be named (FV-1, SD-0303, BSW-750) instead of ids.
- After a write the agents look again, as they do in the app. Agents still only draft. Nothing files with TTB, pays or sends email.

## Tools

Read: `get_company`, `whats_where`, `list_barrels`, `get_history`, `get_ledger`, `list_drafts`, `get_month`, `list_invoices`, `list_customers`, `stock_on_hand`, `get_team`.

Floor: `log_reading`, `start_mash`, `record_still_run`, `fill_barrels`, `regauge_barrel`, `dump_barrel`, `move_to_processing`, `record_bottling`, `remove_taxpaid`, `record_loss`, `undo_entry`.

Month: `approve_draft`, `reject_draft`, `close_month`, `mark_filed`, `import_pos_sales`, `add_supplier_invoice`.

Invoices: `add_customer`, `save_invoice`, `issue_invoice`, `mark_invoice_paid`, `void_invoice`.

Setup: `add_facility`, `add_vessel`, `add_barrels`, `move_barrel`, `add_product`, `invite_member`.

## Not yet

- Rate limits per key (harden pass).
