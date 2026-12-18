import { ActionForm, Submit } from "@/components/app/action-form";
import { CopyUrl } from "@/components/app/copy-url";
import { PageHead, dayYear } from "@/components/app/fields";
import { NewKey } from "@/components/app/new-key";
import { AI_PROVIDERS, type AiProvider, type AskSource } from "@/core/ai/model";
import type { AiConnectionView } from "@/core/ai/queries";
import { ROLES } from "@/core/tenancy/model";
import { wire } from "@/wiring";
import { aiStatus } from "../../lib/ai";
import { requireMember } from "../../lib/company";
import { origin } from "../../lib/session";
import { chooseAiAction, connectAiAction, disconnectAction, disconnectAiAction, revokeKeyAction } from "../actions";

export const metadata = { title: "Connect AI" };

export default async function Connect() {
  const m = await requireMember();
  const app = wire();
  const mcpUrl = `${await origin()}/mcp`;
  const owner = m.can("team");
  const [allKeys, allGrants, conns, ai] = await Promise.all([app.keyList.forOrg(m.org.id), app.grantList.forOrg(m.org.id), app.aiConnections.forOrg(m.org.id), aiStatus(m)]);
  const canSetup = m.can("setup");
  const keys = allKeys.filter((k) => k.userId === m.user.id || owner);
  const grants = allGrants.filter((g) => g.userId === m.user.id || owner);

  return (
    <div>
      <PageHead title="Connect AI" sub={`${app.appName} is made to work with your AI. Hook it up and you can talk to ${m.org.name}'s records instead of clicking through them. It answers from your ledger, and it can't file, pay or send anything.`} />

      {!ai.connected && (
        <section aria-labelledby="start-h" className="mt-6 flex flex-col gap-4 rounded-[18px] bg-char p-5 text-paper shadow-lift sm:flex-row sm:items-center sm:p-6">
          <div className="min-w-0 flex-1">
            <h2 id="start-h" className="font-serif text-[22px] leading-tight font-semibold tracking-[-0.015em]">
              One step left: hook up your AI
            </h2>
            <p className="mt-1.5 max-w-[60ch] text-sm leading-relaxed text-paper/75">
              {app.appName} is built to be run by talking to your AI. Until it&apos;s connected, {app.appName} won&apos;t work the way it&apos;s meant to. The connector below takes about five minutes. Stuck? Tap <b className="font-semibold text-paper">Help</b> any time.
            </p>
          </div>
          <a href="#mcp" className="btn min-h-11 shrink-0 bg-spirit px-5 font-semibold text-ink hover:bg-spirit/90">
            Show me how
          </a>
        </section>
      )}

      <section id="mcp" aria-labelledby="mcp-h" className="mt-7 scroll-mt-24">
        <div className="max-w-[62ch]">
          <p className="lbl">1 · The connector · start here</p>
          <h2 id="mcp-h" className="mt-1 font-serif text-[24px] leading-tight font-semibold tracking-[-0.02em]">
            Hook up the AI you already use
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-2">
            Add {app.appName} to Claude, ChatGPT or any assistant that takes connectors (the techy name is MCP). Then just talk to it: ask what&apos;s in FV-2, log a reading or approve the month&apos;s drafts. It works as you ({ROLES[m.role].name}) and runs on your assistant&apos;s own plan, not the company&apos;s.
          </p>
        </div>

        <section aria-labelledby="addr" className="mt-5 rounded-[14px] bg-card p-5 shadow-lift">
          <h3 id="addr" className="lbl">Your {app.appName} address</h3>
          <div className="mt-2">
            <CopyUrl url={mcpUrl} />
          </div>
          <p className="mt-2 text-xs text-ink-3">Paste it where your assistant adds a connector or MCP server. It sends you here to sign in and pick the company, so there&apos;s no key to copy. An assistant that can&apos;t sign in can use an API key from the bottom of this page.</p>
        </section>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <Steps
          id="claude"
          title="Claude"
          steps={[
            <>
              In Claude, open <b className="font-medium text-ink">Settings → Connectors</b> and choose <b className="font-medium text-ink">Add custom connector</b>.
            </>,
            <>Name it {app.appName} and paste the address above.</>,
            <>
              Click <b className="font-medium text-ink">Connect</b>, sign in here, pick your company and allow it.
            </>,
          ]}
          link={{ href: "https://claude.ai/settings/connectors", label: "Open Claude connectors" }}
          foot="Works on claude.ai, the desktop and phone apps. In Claude Code: claude mcp add --transport http proofline <address>, then /mcp to sign in."
        />
        <Steps
          id="chatgpt"
          title="ChatGPT"
          steps={[
            <>
              In ChatGPT, open <b className="font-medium text-ink">Settings → Apps &amp; Connectors</b>. Turn on developer mode under Advanced if Create is missing.
            </>,
            <>
              Choose <b className="font-medium text-ink">Create</b>, name it {app.appName}, paste the address and pick OAuth.
            </>,
            <>Sign in here, pick your company and allow it.</>,
          ]}
          link={{ href: "https://chatgpt.com/", label: "Open ChatGPT" }}
          foot="Custom connectors need a paid ChatGPT plan; a workspace admin may have to allow them."
        />
      </div>

      <section aria-labelledby="apps" className="mt-6 overflow-hidden rounded-[14px] bg-card shadow-lift">
        <h3 id="apps" className="border-b border-line px-5 py-3.5 font-serif text-lg font-semibold">
          Connected assistants
        </h3>
        {grants.length ? (
          <ul>
            {grants.map((g) => (
              <li key={g.grantId} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-5 py-3 first:border-t-0">
                <span className="min-w-0 flex-1">
                  <b className="block font-medium">{g.clientName}</b>
                  <span className="text-xs text-ink-3">
                    {g.userName} · connected {dayYear(g.connectedAt)} · last active {dayYear(g.lastTokenAt)}
                  </span>
                </span>
                <ActionForm action={disconnectAction} keep>
                  <input type="hidden" name="grantId" value={g.grantId} />
                  <Submit className="btn-ghost min-h-10 px-3 text-sm text-bad" pendingText="Disconnecting…">
                    Disconnect
                  </Submit>
                </ActionForm>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-5 py-4 text-sm text-ink-2">Nothing connected yet.</p>
        )}
      </section>

      <details className="mt-6 rounded-[14px] bg-card shadow-lift">
        <summary className="cursor-pointer px-5 py-4 font-serif text-lg font-semibold">API keys, for scripts and other tools</summary>
        <div className="space-y-5 border-t border-line px-5 py-5">
          <p className="text-sm text-ink-2">For a client that can&apos;t sign in, send a key as a Bearer token. A key acts as you, with your role.</p>
          <NewKey mcpUrl={mcpUrl} appName={app.appName} />
          {keys.length > 0 && (
            <ul className="divide-y divide-line">
              {keys.map((k) => (
                <li key={k.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 py-3 ${k.revokedAt ? "text-ink-4" : ""}`}>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate font-medium">{k.name}</b>
                    <span className="block text-xs text-ink-3">
                      <span className="num">{k.prefix}…</span> · {k.ownerName} · made {dayYear(k.createdAt)} · {k.revokedAt ? `revoked ${dayYear(k.revokedAt)}` : k.lastUsedAt ? `last used ${dayYear(k.lastUsedAt)}` : "never used"}
                    </span>
                  </span>
                  {!k.revokedAt && (
                    <ActionForm action={revokeKeyAction} keep>
                      <input type="hidden" name="id" value={k.id} />
                      <Submit className="btn-ghost min-h-10 px-3 text-sm text-bad" pendingText="Revoking…">
                        Revoke
                      </Submit>
                    </ActionForm>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>
      </section>
      <section id="built-in" aria-labelledby="built-in-h" className="mt-12 scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="max-w-[62ch]">
            <p className="lbl">2 · Built in</p>
            <h2 id="built-in-h" className="mt-1 font-serif text-[24px] leading-tight font-semibold tracking-[-0.02em]">
              Chat with your distillery inside {app.appName}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">
              Connect {m.org.name}&apos;s own Claude or ChatGPT account and everyone here gets{" "}
              {ai.ask ? (
                <a href="/app/ask" className="font-medium text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent">
                  Ask
                </a>
              ) : (
                "a chat screen"
              )}{" "}
              on the floor or at the desk, with no assistant of their own. Questions bill to that account. The key is checked with the provider, stored encrypted and used only for this company.
            </p>
          </div>
          <AskStatus source={ai.source} name={ai.provider} />
        </div>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          {(Object.keys(AI_PROVIDERS) as AiProvider[]).map((p) => (
            <AiCard key={p} provider={p} conn={conns.find((c) => c.provider === p) ?? null} others={conns.length} canSetup={canSetup} />
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-ink-3">
          Why a key and not a sign-in? Anthropic and OpenAI don&apos;t yet let apps like {app.appName} sign in to your account and get a key for you, so you paste one once.
        </p>
      </section>

    </div>
  );
}

function AskStatus({ source, name }: { source: AskSource; name: string | null }) {
  const on = source === "company" || source === "app";
  return (
    <p className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ${on ? "bg-good/10 text-good" : "bg-spirit/15 text-warn"}`}>
      <span aria-hidden className={`size-1.5 rounded-full ${on ? "bg-good" : "bg-spirit"}`} />
      {source === "company" ? `Ask is using ${name}` : source === "app" ? `Ask is using ${name} (shared trial key)` : source === "broken" ? `Reconnect ${name ?? "your AI"}` : "Not connected yet"}
    </p>
  );
}

/** One provider: how to get a key and paste it, or the connection with its controls. */
function AiCard({ provider, conn, others, canSetup }: { provider: AiProvider; conn: AiConnectionView | null; others: number; canSetup: boolean }) {
  const p = AI_PROVIDERS[provider];
  return (
    <section aria-labelledby={`ai-${provider}`} className={`flex flex-col rounded-[18px] p-5 sm:p-6 ${conn?.active ? "bg-char text-paper shadow-lift" : "bg-card shadow-lift"}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id={`ai-${provider}`} className="font-serif text-[22px] leading-tight font-semibold tracking-[-0.015em]">
            {p.name}
          </h3>
          <p className={`mt-0.5 text-xs ${conn?.active ? "text-paper/60" : "text-ink-3"}`}>by {p.maker}</p>
        </div>
        {conn &&
          (conn.active ? (
            <span className="stamp border-spirit text-spirit">Ask uses this</span>
          ) : (
            <span className="rounded-full bg-good/10 px-2.5 py-1 text-xs font-medium text-good">Connected</span>
          ))}
      </div>

      {conn ? (
        <>
          <p className={`num mt-4 text-sm ${conn.active ? "text-paper/80" : "text-ink-2"}`}>
            Key {conn.hint} · added by {conn.addedBy} on {dayYear(conn.addedAt)}
          </p>
          {canSetup ? (
            <div className="mt-auto flex flex-wrap items-start gap-2 pt-5">
              {!conn.active && others > 1 && (
                <ActionForm action={chooseAiAction} keep>
                  <input type="hidden" name="provider" value={provider} />
                  <Submit className="btn-primary" pendingText="Switching…">
                    Use for Ask
                  </Submit>
                </ActionForm>
              )}
              <details className="group">
                <summary className={`btn min-h-11 list-none px-4 [&::-webkit-details-marker]:hidden ${conn.active ? "bg-white/10 text-paper hover:bg-white/15" : "bg-sunk text-ink hover:bg-sunk-2"}`}>Replace key</summary>
                <KeyForm provider={provider} dark={conn.active} />
              </details>
              <ActionForm action={disconnectAiAction} keep tone={conn.active ? "dark" : "light"}>
                <input type="hidden" name="provider" value={provider} />
                <Submit className={`btn-ghost min-h-11 px-3 ${conn.active ? "text-[#f3a58f] hover:bg-white/10" : "text-bad"}`} pendingText="Disconnecting…">
                  Disconnect
                </Submit>
              </ActionForm>
            </div>
          ) : (
            <p className={`mt-4 text-xs ${conn.active ? "text-paper/60" : "text-ink-3"}`}>Only an owner can change it.</p>
          )}
        </>
      ) : canSetup ? (
        <ol className="mt-4 flex flex-1 flex-col gap-4 text-sm text-ink-2">
          <li className="flex gap-3">
            <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-char text-xs font-semibold text-paper">1</span>
            <span className="flex-1 pt-0.5">
              Open {p.maker}&apos;s key page, sign in and create a key named {"\u201c"}Proofline{"\u201d"}.
              <a href={p.keyUrl} target="_blank" rel="noreferrer" className="btn-secondary mt-3 flex w-full sm:w-fit">
                Get a {p.name} key
                <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M7 17 17 7M9 7h8v8" />
                </svg>
              </a>
            </span>
          </li>
          <li className="flex gap-3">
            <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-char text-xs font-semibold text-paper">2</span>
            <span className="min-w-0 flex-1 pt-0.5">
              Paste it here. {p.maker} checks it before it&apos;s saved.
              <KeyForm provider={provider} dark={false} />
            </span>
          </li>
        </ol>
      ) : (
        <p className="mt-4 text-sm text-ink-2">Not connected. An owner can connect it here.</p>
      )}
    </section>
  );
}

function KeyForm({ provider, dark }: { provider: AiProvider; dark: boolean }) {
  const p = AI_PROVIDERS[provider];
  return (
    <ActionForm action={connectAiAction} tone={dark ? "dark" : "light"} className="mt-3">
      <input type="hidden" name="provider" value={provider} />
      <label htmlFor={`key-${provider}`} className="sr-only">
        {p.name} key
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={`key-${provider}`}
          name="key"
          type="password"
          required
          autoComplete="off"
          spellCheck={false}
          placeholder={p.example}
          className={`field num min-w-0 flex-1 ${dark ? "border-white/15 bg-white/[0.06] text-paper placeholder:text-paper/35 focus:bg-white/10" : ""}`}
        />
        <Submit className="btn-primary" pendingText="Checking…">
          Connect
        </Submit>
      </div>
    </ActionForm>
  );
}

function Steps({ id, title, steps, link, foot }: { id: string; title: string; steps: React.ReactNode[]; link: { href: string; label: string }; foot: string }) {
  return (
    <section aria-labelledby={id} className="flex flex-col rounded-[14px] bg-card p-5 shadow-lift">
      <h3 id={id} className="font-serif text-xl font-semibold">
        In {title}
      </h3>
      <ol className="mt-3 flex-1 space-y-2.5 text-sm text-ink-2">
        {steps.map((s, n) => (
          <li key={n} className="flex gap-3">
            <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-char text-xs font-semibold text-paper">{n + 1}</span>
            <span className="pt-0.5">{s}</span>
          </li>
        ))}
      </ol>
      <a href={link.href} target="_blank" rel="noreferrer" className="btn-secondary mt-4 self-start">
        {link.label}
      </a>
      <p className="mt-3 text-xs text-ink-3">{foot}</p>
    </section>
  );
}
