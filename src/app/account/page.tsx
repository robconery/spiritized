import { Header } from "@/components/header";
import Link from "next/link";
import { FOUNDING_LOCK_YEARS, PLANS, planById } from "@/billing/plans";
import { wire } from "@/wiring";
import { requireUser } from "../lib/session";
import { checkoutAction, portalAction } from "./actions";
import { AvatarForm, DeleteAccountForm, NameForm, SignOutButton } from "./forms";

export const metadata = { title: "Account" };

const BILLING_NOTES: Record<string, { tone: "good" | "bad"; text: string }> = {
  done: { tone: "good", text: "Thanks! Your plan updates as soon as Stripe confirms the payment, usually within a few seconds." },
  off: { tone: "bad", text: "Billing isn't set up yet. Add your Stripe keys to turn it on." },
  failed: { tone: "bad", text: "We couldn't reach Stripe. Nothing was charged. Try again in a minute." },
};

const date = (d: Date) => d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-line py-8 md:grid-cols-[220px_1fr] md:gap-10">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {hint && <p className="mt-1 text-sm text-ink-3">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ checkout?: string; billing?: string }> }) {
  const user = await requireUser();
  const app = wire();
  const billing = await app.billingSummary.forUser(user.id);
  const plan = planById(billing.planId);
  const { checkout, billing: billingFlag } = await searchParams;
  const note = BILLING_NOTES[checkout === "done" ? "done" : (billingFlag ?? "")];
  const upgrades = PLANS.filter((p) => p.id !== plan.id && "priceEnv" in p);

  return (
    <>
      <Header signedIn email={user.email} />
      <main className="mx-auto max-w-5xl px-5 py-10">
        <Link href="/app" className="text-sm text-ink-3 hover:text-accent">Back to the app</Link>
        <h1 className="mt-2 font-serif text-[32px] leading-tight font-semibold tracking-[-0.018em]">Account</h1>
        <p className="mt-1 text-sm text-ink-2">Signed in as {user.email}</p>

        <div className="mt-8">
          <Section title="Profile" hint="How you appear in the app.">
            <div className="space-y-5">
              <AvatarForm image={user.image ?? null} initial={(user.name || user.email).slice(0, 1).toUpperCase()} />
              <NameForm name={user.name ?? ""} />
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-ink-3">Email</dt>
                  <dd className="mt-0.5 font-medium">{user.email}</dd>
                </div>
                <div>
                  <dt className="text-ink-3">Member since</dt>
                  <dd className="mt-0.5 font-medium">{date(new Date(user.createdAt))}</dd>
                </div>
              </dl>
            </div>
          </Section>

          <Section title="Plan and billing" hint="Payments are handled by Stripe.">
            <div className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-sm text-ink-3">Current plan</p>
                  <p className="mt-0.5 text-lg font-semibold">
                    {plan.name}{" "}
                    <span className="text-sm font-normal text-ink-3">
                      {plan.price} {plan.period}
                    </span>
                  </p>
                  {billing.renewsAt && billing.planId !== "free" && (
                    <p className="mt-1 text-sm text-ink-2">
                      {billing.cancelAtPeriodEnd ? "Ends" : "Renews"} on {date(billing.renewsAt)}
                    </p>
                  )}
                  {billing.status === "past_due" && <p className="mt-1 text-sm text-warn">Your last payment failed. Update your card to keep your plan.</p>}
                </div>
                {app.billingReady && (
                  <div className="flex flex-wrap gap-2">
                    {billing.canManage && (
                      <form action={portalAction}>
                        <button className="btn-secondary">Manage billing</button>
                      </form>
                    )}
                  </div>
                )}
              </div>
              {(!billing.canManage || billing.planId === "free") && (
                <div className="mt-5 border-t border-line pt-5">
                  <p className="text-sm font-medium">Become a founding member</p>
                  <p className="mt-0.5 text-sm text-ink-2">Half of the regular price, locked for {FOUNDING_LOCK_YEARS} years. Pick the size by the proof gallons you make in a year.</p>
                  <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                    {upgrades.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-3 rounded-[10px] bg-sunk px-4 py-3">
                        <span>
                          <b className="block text-sm font-semibold">{p.size}</b>
                          <span className="num text-sm text-ink-2">
                            {p.price} {p.period}
                          </span>
                        </span>
                        {app.billingReady ? (
                          <form action={checkoutAction}>
                            <input type="hidden" name="plan" value={p.id} />
                            <button className="btn-primary min-h-10 px-3 text-sm">Join</button>
                          </form>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {!app.billingReady && (
                <p className="mt-4 rounded-lg bg-sunk px-3 py-2 text-sm text-ink-2">
                  Billing isn&apos;t set up yet. Add <code className="font-mono text-xs">STRIPE_SECRET_KEY</code> and the founding prices{" "}
                  <code className="font-mono text-xs">STRIPE_PRICE_FOUNDING_1</code> to <code className="font-mono text-xs">_4</code> to <code className="font-mono text-xs">.dev.vars</code> to turn it
                  on. The README walks through it.
                </p>
              )}
              {note && (
                <p role="status" className={`mt-4 rounded-lg px-3 py-2 text-sm ${note.tone === "good" ? "bg-good/5 text-good" : "bg-bad/5 text-bad"}`}>
                  {note.text}
                </p>
              )}
            </div>
          </Section>

          <Section title="Session">
            <SignOutButton />
          </Section>

          <Section title="Delete account" hint="Permanent.">
            <DeleteAccountForm paying={billing.canManage && billing.status !== "canceled"} />
          </Section>
        </div>
      </main>
    </>
  );
}
