import Link from "next/link";
import { FOUNDING_PLANS, FULL_PLANS, planById } from "@/billing/plans";
import { ActionForm, Submit } from "@/components/app/action-form";
import { Logo } from "@/components/site/icons";
import { INVITE_TRIALS, overview } from "@/core/admin/model";
import { accessFor, isFounding, type AccessState } from "@/core/billing/model";
import { wire } from "@/wiring";
import { requireAdmin } from "../lib/admin";
import { compAction, extendAction, inviteAction, sizeAction } from "./actions";

export const metadata = { title: "Admin" };

const money = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const day = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "Pacific/Honolulu" });

const STATE: Record<AccessState, { label: string; tone: string }> = {
  active: { label: "Paying", tone: "bg-good/10 text-good" },
  trial: { label: "Trial", tone: "bg-spirit/20 text-warn" },
  comped: { label: "Free", tone: "bg-sunk-2 text-ink-2" },
  unpaid: { label: "No trial yet", tone: "bg-sunk text-ink-3" },
  lapsed: { label: "Read-only", tone: "bg-bad/10 text-bad" },
  sample: { label: "Sample", tone: "bg-sunk text-ink-3" },
};

/** Rob's admin tools (D-039): revenue, every distillery, invites. Only ADMIN_EMAILS can open it. */
export default async function Admin() {
  const user = await requireAdmin();
  const app = wire();
  const [companies, invites, offer] = await Promise.all([app.adminReader.companies(), app.adminReader.invites(), app.foundingOffer()]);
  const now = app.now();
  const o = overview(companies, now, app.planPriceCents);
  const readOnly = o.counts.unpaid + o.counts.lapsed;
  const names = new Map(companies.map((c) => [c.orgId, c.name]));

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-paper/85 backdrop-blur-xl">
        <div className="mx-auto flex min-h-14 max-w-[1320px] items-center gap-3 px-4 sm:px-6">
          <Link href="/app" aria-label={`${app.appName} app`} className="flex min-h-11 items-center">
            <Logo height={36} alt="" />
          </Link>
          <span aria-hidden className="h-5 w-px bg-line-2" />
          <span className="text-sm font-semibold">Admin</span>
          <span className="ml-auto hidden text-xs text-ink-3 sm:inline">{user.email}</span>
          <Link href="/app" className="btn-ghost min-h-10 px-3 text-sm">
            Back to the app
          </Link>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6">
        <h1 className="font-serif text-[32px] leading-tight font-semibold tracking-[-0.018em]">Admin</h1>
        <p className="mt-1 text-sm text-ink-2">Every real distillery on {app.appName}. Sample distilleries aren&apos;t counted.</p>

        <section aria-label="Numbers" className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Monthly revenue" value={money(o.mrrCents)} sub={`${o.counts.active} paying · ${offer.total - offer.left} of ${offer.total} founding places taken`} lead />
          <Stat label="In trial" value={String(o.counts.trial)} sub={o.trialCents ? `${money(o.trialCents)} a month if they stay` : "None right now"} />
          <Stat label="Free" value={String(o.counts.comped)} sub="Design partners and yours" />
          <Stat label="Read-only" value={String(readOnly)} sub={`${o.counts.unpaid} never started · ${o.counts.lapsed} ended`} />
        </section>

        {o.endingSoon.length > 0 && (
          <section aria-labelledby="ending" className="mt-4 rounded-[14px] bg-spirit/12 px-5 py-4 ring-1 ring-spirit/30">
            <h2 id="ending" className="text-sm font-semibold">Trials ending this week</h2>
            <ul className="mt-1.5 flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-2">
              {o.endingSoon.map((t) => (
                <li key={t.orgId}>
                  <b className="font-medium text-ink">{t.name}</b> · {day(t.trialEnd)}
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mt-8 grid gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
          <section aria-labelledby="cos" className="min-w-0">
            <h2 id="cos" className="font-serif text-xl font-semibold">
              Distilleries <span className="num text-base font-normal text-ink-3">{companies.length}</span>
            </h2>
            {companies.length === 0 ? (
              <p className="mt-3 rounded-[14px] border border-dashed border-line-2 px-6 py-10 text-center text-sm text-ink-3">No distilleries yet. Invite one on the right.</p>
            ) : (
              <ul className="mt-3 grid gap-3">
                {companies.map((c) => {
                  const a = accessFor({ sample: false, comped: c.comped }, c.sub, now);
                  const live = c.sub?.stripeSubscriptionId && ["trialing", "active", "past_due"].includes(c.sub.status);
                  const plan = c.sub ? planById(c.sub.plan) : null;
                  return (
                    <li key={c.orgId} className="card p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-2">
                            <b className="text-base font-semibold">{c.name}</b>
                            <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATE[a.state].tone}`}>{STATE[a.state].label}</span>
                            {c.sub?.status === "past_due" && <span className="rounded-full bg-bad/10 px-2.5 py-0.5 text-xs font-medium text-bad">Card failing</span>}
                          </p>
                          <p className="mt-0.5 text-sm text-ink-2">
                            {c.ownerName ? `${c.ownerName} · ` : ""}
                            <a href={`mailto:${c.ownerEmail}`} className="underline decoration-line-2 underline-offset-2 hover:decoration-ink">
                              {c.ownerEmail}
                            </a>
                          </p>
                        </div>
                        <dl className="grid grid-cols-3 gap-x-6 text-sm">
                          <div>
                            <dt className="text-xs text-ink-3">Size</dt>
                            <dd className="mt-0.5 font-medium">{live && plan && "size" in plan ? `${plan.price}/mo` : "–"}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-ink-3">{a.state === "trial" ? "Trial ends" : "Renews"}</dt>
                            <dd className="num mt-0.5 font-medium">{a.state === "trial" && a.trialEnd ? day(a.trialEnd) : live && c.sub?.currentPeriodEnd ? day(c.sub.currentPeriodEnd) : "–"}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-ink-3">Team</dt>
                            <dd className="num mt-0.5 font-medium">{c.members}</dd>
                          </div>
                        </dl>
                      </div>

                      <div className="mt-4 flex flex-wrap items-start gap-2 border-t border-line pt-4">
                        <ActionForm action={compAction} keep>
                          <input type="hidden" name="orgId" value={c.orgId} />
                          <input type="hidden" name="comped" value={c.comped ? "0" : "1"} />
                          <Submit className="btn-secondary min-h-10 px-3.5 text-sm" pendingText="…">
                            {c.comped ? "Make it paying" : "Make it free"}
                          </Submit>
                        </ActionForm>
                        {a.state === "trial" && (
                          <ActionForm action={extendAction} keep className="flex gap-2">
                            <input type="hidden" name="orgId" value={c.orgId} />
                            <label className="sr-only" htmlFor={`days-${c.orgId}`}>
                              Days to add
                            </label>
                            <select id={`days-${c.orgId}`} name="days" defaultValue="7" className="field min-h-10 w-28 text-sm">
                              {[7, 14, 30].map((d) => (
                                <option key={d} value={d}>
                                  +{d} days
                                </option>
                              ))}
                            </select>
                            <Submit className="btn-secondary min-h-10 px-3.5 text-sm" pendingText="…">
                              Add to trial
                            </Submit>
                          </ActionForm>
                        )}
                        {live && (
                          <ActionForm action={sizeAction} keep className="flex gap-2">
                            <input type="hidden" name="orgId" value={c.orgId} />
                            <label className="sr-only" htmlFor={`size-${c.orgId}`}>
                              Size
                            </label>
                            <select id={`size-${c.orgId}`} name="planId" defaultValue={c.sub?.plan} className="field min-h-10 w-56 text-sm">
                              {(isFounding(c.sub?.plan ?? "") ? FOUNDING_PLANS : FULL_PLANS).map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.size} · {p.price}
                                </option>
                              ))}
                            </select>
                            <Submit className="btn-secondary min-h-10 px-3.5 text-sm" pendingText="…">
                              Change size
                            </Submit>
                          </ActionForm>
                        )}
                        {c.sub && (
                          <a href={app.stripeCustomerUrl(c.sub.stripeCustomerId)} target="_blank" rel="noreferrer" className="btn-ghost min-h-10 px-3 text-sm">
                            Open in Stripe ↗
                          </a>
                        )}
                        <span className="ml-auto self-center text-xs text-ink-3">Since {day(c.createdAt)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <aside className="space-y-6">
            <section aria-labelledby="inv" className="card p-5">
              <h2 id="inv" className="font-serif text-lg font-semibold">
                Invite a distiller
              </h2>
              <p className="mt-1 text-sm text-ink-2">They get an email from you with a sign-up link. When they set up their distillery with that address, it gets what you pick here.</p>
              <ActionForm action={inviteAction} className="mt-4 grid gap-3">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium">Email</span>
                  <input name="email" type="email" required autoComplete="off" className="field" placeholder="grant@distillery.com" />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium">What they get</span>
                  <select name="offer" defaultValue="14" className="field">
                    {INVITE_TRIALS.map((d) => (
                      <option key={d} value={d}>
                        {d}-day trial
                      </option>
                    ))}
                    <option value="free">Free for good (design partner)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium">A line from you</span>
                  <textarea name="note" rows={3} maxLength={600} className="field min-h-20 py-2.5" placeholder="Great to meet you at the guild meeting." />
                  <span className="mt-1 block text-xs text-ink-3">Optional. It goes at the top of the email.</span>
                </label>
                <div>
                  <Submit pendingText="Sending…">Send invite</Submit>
                </div>
              </ActionForm>
            </section>

            <section aria-labelledby="sent" className="card p-5">
              <h2 id="sent" className="font-serif text-lg font-semibold">
                Invites <span className="num text-sm font-normal text-ink-3">{invites.length}</span>
              </h2>
              {invites.length === 0 ? (
                <p className="mt-2 text-sm text-ink-3">None sent yet.</p>
              ) : (
                <ul className="mt-3 divide-y divide-line">
                  {invites.map((i) => (
                    <li key={i.id} className="py-2.5 text-sm">
                      <p className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate font-medium">{i.email}</span>
                        <span className="shrink-0 text-xs text-ink-3">{day(i.createdAt)}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-ink-2">
                        {i.comped ? "Free for good" : `${i.trialDays}-day trial`} ·{" "}
                        {i.acceptedAt ? <span className="text-good">Signed up{i.orgId && names.get(i.orgId) ? `: ${names.get(i.orgId)}` : ""}</span> : "Waiting"}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}

function Stat({ label, value, sub, lead = false }: { label: string; value: string; sub: string; lead?: boolean }) {
  return (
    <div className={`rounded-[18px] p-5 ${lead ? "bg-char text-paper" : "bg-card shadow-lift"}`}>
      <p className={`text-xs font-medium ${lead ? "text-paper/60" : "text-ink-3"}`}>{label}</p>
      <p className={`num mt-1 text-[30px] leading-tight font-semibold tracking-[-0.03em] ${lead ? "text-spirit" : ""}`}>{value}</p>
      <p className={`mt-0.5 text-xs ${lead ? "text-paper/60" : "text-ink-3"}`}>{sub}</p>
    </div>
  );
}
