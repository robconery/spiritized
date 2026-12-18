# Ask: chat with your distillery

Ask is the chat screen in the app (`/app/ask`, the middle button on a phone). People ask in plain words and get answers from the distillery's own ledger. When a question would change something ("log FV-2 at 1.010, 82 degrees"), the answer comes back as a card with a **Post** button. Nothing posts until someone taps it, and **Undo** reverses what a card posted. See D-026 and D-027 in `docs/decisions.md`.

## Connect a company's AI account

Each company runs Ask on its own Claude or ChatGPT account (D-028). An owner opens **Connect AI** in the app and, under **1 · Built in**:

1. Taps **Get a Claude key** (https://platform.claude.com/settings/keys) or **Get a ChatGPT key** (https://platform.openai.com/api-keys) and creates a key named "Proofline".
2. Pastes it and taps **Connect**. Proofline checks it with the provider before saving it, seals it (AES-256-GCM) and keeps only the sealed value and the last four characters.

The first key connected is the one Ask uses. With both connected, **Use for Ask** switches. **Replace key** and **Disconnect** are on the same card.

There is no "Sign in with Claude/ChatGPT" button because neither provider offers hosted apps a sign-in that returns a key. Anthropic's API keys come only from the Console, and OpenAI's "Sign in with ChatGPT" gives websites identity only. People who want their own assistant (Claude, ChatGPT, Grok, Muse...) use **2 · Bring your own** on the same page, over MCP, on their own plan.

## Server setup

1. Set a secret that seals the stored keys:
   ```bash
   openssl rand -base64 32                      # then, local: AI_KEY_SECRET=... in .dev.vars
   bunx wrangler secret put AI_KEY_SECRET --name proofline
   ```
   Without it the keys are sealed with `BETTER_AUTH_SECRET`. Changing it later makes stored keys unreadable: Ask then asks an owner to reconnect.
2. Optional: `ANTHROPIC_API_KEY` is an app-wide Claude key used for any company that hasn't connected its own.

Order Ask uses: the company's key, then `ANTHROPIC_API_KEY`, then **practice mode**, which answers simple questions about tanks, barrels, drafts, the month, invoices and bottles by keyword and turns a typed or spoken reading into a card. The badge on Ask says which one is answering.

## How it works

- Claude: Claude Opus 5.5 (`claude-opus-5-5`) over the Messages API with the official SDK (`@anthropic-ai/sdk`), streamed. Effort is `low` because most questions are lookups and the person is waiting on a phone. Server-side refusal fallback is on (`fallbacks: "default"`).
- ChatGPT: `gpt-6.2-sol` over OpenAI's Responses API (`openai` SDK), reasoning effort low, `store: false`.
- Tools: the same tools as the MCP server (`src/app/lib/mcp/tools.ts`), run as the person asking, in their company, with their role. Read-only tools run by themselves. Every other tool becomes a card (`runsAlone` in `src/core/chat/model.ts`).
- Numbers: the instructions tell the model to take every number from a tool result. Each lookup shows as a chip above the answer.
- History: kept in the browser (`localStorage`, per company), text only. Each question sends the last 16 lines.
- Cost: tools and the standing instructions are cached, so a follow-up question pays mostly for the new lookup. A typical question is one to three model calls.

## Files

| What | Where |
|---|---|
| Rules, instructions, starter questions | `src/core/chat/model.ts` |
| The model port | `src/core/chat/ports.ts` |
| Claude and ChatGPT adapters, key check, practice stand-in | `src/adapters/ai/` |
| Connecting keys (rules, commands) | `src/core/ai/` |
| Sealing keys, stored keys | `src/adapters/system/secret-box.ts`, `src/adapters/d1/ai.ts` |
| Which model answers | `chatFor` in `src/wiring.ts` |
| The Connect AI page | `src/app/app/connect/page.tsx` |
| The question loop | `src/app/lib/chat/run.ts` |
| The stream route, Post and Undo actions, the screen | `src/app/app/ask/` |
