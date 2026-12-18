import { ActionForm, Submit } from "@/components/app/action-form";
import { CopyUrl } from "@/components/app/copy-url";
import { PageHead, dayYear } from "@/components/app/fields";
import { NewKey } from "@/components/app/new-key";
import { ROLES } from "@/core/tenancy/model";
import { wire } from "@/wiring";
import { requireMember } from "../../lib/company";
import { origin } from "../../lib/session";
import { disconnectAction, revokeKeyAction } from "../actions";

export const metadata = { title: "Connect Claude or ChatGPT" };

export default async function Connect() {
  const m = await requireMember();
  const app = wire();
  const mcpUrl = `${await origin()}/mcp`;
  const owner = m.can("team");
  const [allKeys, allGrants] = await Promise.all([app.keyList.forOrg(m.org.id), app.grantList.forOrg(m.org.id)]);
  const keys = allKeys.filter((k) => k.userId === m.user.id || owner);
  const grants = allGrants.filter((g) => g.userId === m.user.id || owner);

  return (
    <div>
      <PageHead title="Connect Claude or ChatGPT" sub={`Ask what's in FV-2, log a reading, approve the month's drafts or write an invoice, from the assistant you already use. It works as you: ${ROLES[m.role].name} at ${m.org.name}`} />

      <section aria-labelledby="addr" className="mt-6 rounded-[14px] bg-card p-5 shadow-lift">
        <h2 id="addr" className="lbl">Your {app.appName} address</h2>
        <div className="mt-2">
          <CopyUrl url={mcpUrl} />
        </div>
        <p className="mt-2 text-xs text-ink-3">Paste it into the assistant. It sends you here to sign in and pick the company; no key to copy.</p>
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
        <h2 id="apps" className="border-b border-line px-5 py-3.5 font-serif text-lg font-semibold">
          Connected apps
        </h2>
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
    </div>
  );
}

function Steps({ id, title, steps, link, foot }: { id: string; title: string; steps: React.ReactNode[]; link: { href: string; label: string }; foot: string }) {
  return (
    <section aria-labelledby={id} className="flex flex-col rounded-[14px] bg-card p-5 shadow-lift">
      <h2 id={id} className="font-serif text-xl font-semibold">
        Connect {title}
      </h2>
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
