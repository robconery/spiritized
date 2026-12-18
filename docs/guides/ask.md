# Ask: chat with your distillery

Ask is the chat screen in the app (`/app/ask`, the middle button on a phone). People ask in plain words and get answers from the distillery's own ledger. When a question would change something ("log FV-2 at 1.010, 82 degrees"), the answer comes back as a card with a **Post** button. Nothing posts until someone taps it, and **Undo** reverses what a card posted. See D-026 and D-027 in `docs/decisions.md`.

## Turn on Claude

Without a key, Ask runs in **practice mode**: it answers simple questions about tanks, barrels, drafts, the month, invoices and bottles by keyword, and turns a typed or spoken reading into a card. With a key it answers anything the ledger can answer.

1. Create an API key in the Claude Console: https://platform.claude.com/settings/keys
2. Local: add it to `.dev.vars`:
   ```
   ANTHROPIC_API_KEY=sk-ant-...
   ```
   and restart `bun run dev`.
3. Production:
   ```bash
   bunx wrangler secret put ANTHROPIC_API_KEY --name proofline
   ```

The practice-mode badge on the empty screen disappears once the key is set.

## How it works

- Model: Claude Opus 5.5 (`claude-opus-5-5`) over the Messages API with the official SDK (`@anthropic-ai/sdk`), streamed. Effort is `low` because most questions are lookups and the person is waiting on a phone. Server-side refusal fallback is on (`fallbacks: "default"`).
- Tools: the same tools as the MCP server (`src/app/lib/mcp/tools.ts`), run as the person asking, in their company, with their role. Read-only tools run by themselves. Every other tool becomes a card (`runsAlone` in `src/core/chat/model.ts`).
- Numbers: the instructions tell the model to take every number from a tool result. Each lookup shows as a chip above the answer.
- History: kept in the browser (`localStorage`, per company), text only. Each question sends the last 16 lines.
- Cost: tools and the standing instructions are cached, so a follow-up question pays mostly for the new lookup. A typical question is one to three model calls.

## Files

| What | Where |
|---|---|
| Rules, instructions, starter questions | `src/core/chat/model.ts` |
| The model port | `src/core/chat/ports.ts` |
| Claude adapter, practice stand-in | `src/adapters/ai/` |
| The question loop | `src/app/lib/chat/run.ts` |
| The stream route, Post and Undo actions, the screen | `src/app/app/ask/` |
