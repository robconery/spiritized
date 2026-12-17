import { ActionForm, Submit } from "@/components/app/action-form";
import { PageHead, dayYear } from "@/components/app/fields";
import { NewKey } from "@/components/app/new-key";
import { ROLES } from "@/core/tenancy/model";
import { wire } from "@/wiring";
import { requireMember } from "../../lib/company";
import { revokeKeyAction } from "../actions";

export const metadata = { title: "Connect an assistant" };

export default async function Connect() {
  const m = await requireMember();
  const app = wire();
  const keys = (await app.keyList.forOrg(m.org.id)).filter((k) => k.userId === m.user.id || m.can("team"));
  const mcpUrl = `${app.appUrl.replace(/\/$/, "")}/mcp`;

  return (
    <div>
      <PageHead title="Connect an assistant" sub={`Use ${m.org.name} from Claude or any app that speaks MCP: ask what's in FV-2, log a reading, approve drafts, write an invoice.`} />
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <section aria-labelledby="new" className="rounded-[14px] bg-card p-5 shadow-lift">
            <h2 id="new" className="font-serif text-lg font-semibold">Make a key</h2>
            <p className="mt-1 mb-4 text-sm text-ink-2">
              A key acts as you, in {m.org.name}, as {ROLES[m.role].name}. It can do what you can do here, and no more.
            </p>
            <NewKey mcpUrl={mcpUrl} appName={app.appName} />
          </section>

          <section aria-labelledby="keys" className="overflow-hidden rounded-[14px] bg-card shadow-lift">
            <h2 id="keys" className="border-b border-line px-5 py-3.5 font-serif text-lg font-semibold">
              Keys
            </h2>
            {keys.length ? (
              <ul>
                {keys.map((k) => (
                  <li key={k.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-5 py-3 first:border-t-0 ${k.revokedAt ? "text-ink-4" : ""}`}>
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
            ) : (
              <p className="px-5 py-4 text-sm text-ink-2">No keys yet.</p>
            )}
          </section>
        </div>

        <aside className="space-y-4 rounded-[14px] bg-sunk p-5 text-sm text-ink-2">
          <p>
            <b className="block text-ink">Server address</b>
            <span className="num break-all">{mcpUrl}</span>
          </p>
          <p>
            <b className="block text-ink">What it can do</b>
            Read what&apos;s in every tank and barrel, the ledger, drafts, month reports and invoices. Log floor work, approve or reject drafts, close a month, write and issue invoices, and set up tanks, barrels and products.
          </p>
          <p>
            <b className="block text-ink">What it can&apos;t</b>
            File with TTB, pay anything or send email. Closed months stay locked. Every entry it makes shows your name in the ledger.
          </p>
        </aside>
      </div>
    </div>
  );
}
