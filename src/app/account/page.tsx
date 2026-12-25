import { Header } from "@/components/header";
import Link from "next/link";
import { FOUNDING_LOCK_YEARS, planById } from "@/billing/plans";
import { TRIAL_DAYS, isFounding } from "@/core/billing/model";
import { wire } from "@/wiring";
import { requireMember } from "../lib/company";
import { portalAction } from "./actions";
import { AvatarForm, DeleteAccountForm, NameForm, SignOutButton } from "./forms";

export const metadata = { title: "Account" };

const BILLING_NOTES: Record<string, { tone: "good" | "bad"; text: string }> = {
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

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ billing?: string }> }) {
  const m = await requireMember();
  const { user, org, access } = m;
  const app = wire();
  const billing = await app.billingSummary.forOrg(org.id);
  const plan = planById(billing.planId);
  const note = BILLING_NOTES[(await searchParams).billing ?? ""];
  const owner = m.can("billing");
  const canExport = m.can("export");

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

          <Section title="Billing" hint={`For ${org.name}. Each distillery has its own plan; the owner pays and the whole team is covered.`}>
            <div className="card p-5">
              {access.state === "sample" ? (
                <p className="text-sm text-ink-2">The sample distillery is free. Set up your own distillery to start a {TRIAL_DAYS}-day trial.</p>
              ) : access.state === "comped" ? (
                <p className="text-sm text-ink-2">{org.name} is free. Nothing to pay.</p>
              ) : access.state === "unpaid" || access.state === "lapsed" ? (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold">{access.state === "unpaid" ? "No plan yet" : "Your plan has ended"}</p>
                    <p className="mt-0.5 text-sm text-ink-2">
                      {access.state === "unpaid"
                        ? `Pick your size and start a ${TRIAL_DAYS}-day trial. Until then, ${org.name} is read-only.`
                        : `${org.name} is read-only. Everything is still here and you can export it. Pick a size to keep logging.`}
                    </p>
                  </div>
                  {owner ? (
                    <Link href="/subscribe" className="btn-primary">
                      {access.state === "unpaid" ? "Start your trial" : "Pick your size"}
                    </Link>
                  ) : (
                    <p className="text-sm text-ink-3">The owner can start it.</p>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-sm text-ink-3">{access.state === "trial" ? "Free trial" : "Current plan"}</p>
                    <p className="mt-0.5 text-lg font-semibold">
                      {plan.name} · {plan.size}{" "}
                      <span className="text-sm font-normal text-ink-3">
                        {plan.price} {plan.period}
                      </span>
                    </p>
                    {access.state === "trial" && billing.trialEnd && (
                      <p className="mt-1 text-sm text-ink-2">
                        {billing.cancelAtPeriodEnd
                          ? `Cancelled. ${org.name} turns read-only on ${date(billing.trialEnd)}.`
                          : `Your card is charged ${plan.price} on ${date(billing.trialEnd)}, then every month.${isFounding(plan.id) ? ` Founding price locked for ${FOUNDING_LOCK_YEARS} years.` : ""}`}
                      </p>
                    )}
                    {access.state === "active" && billing.renewsAt && (
                      <p className="mt-1 text-sm text-ink-2">
                        {billing.cancelAtPeriodEnd ? "Ends" : "Renews"} on {date(billing.renewsAt)}
                      </p>
                    )}
                    {billing.status === "past_due" && <p className="mt-1 text-sm text-warn">The last payment failed. Update the card to keep the plan.</p>}
                  </div>
                  {owner && billing.canManage && app.billingReady && (
                    <form action={portalAction}>
                      <button className="btn-secondary">Manage billing</button>
                    </form>
                  )}
                </div>
              )}
              {note && (
                <p role="status" className={`mt-4 rounded-lg px-3 py-2 text-sm ${note.tone === "good" ? "bg-good/5 text-good" : "bg-bad/5 text-bad"}`}>
                  {note.text}
                </p>
              )}
            </div>
          </Section>

          {canExport && (
            <Section title="Your data" hint="On any plan, and after you cancel.">
              <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
                <p className="max-w-md text-sm text-ink-2">
                  Download everything {org.name} has here: the ledger, barrels, reports, products, customers and invoices, as spreadsheets and one JSON file.
                </p>
                <a href="/app/export" download className="btn-secondary">
                  Export everything
                </a>
              </div>
            </Section>
          )}

          <Section title="Session">
            <SignOutButton userId={user.id} />
          </Section>

          <Section title="Delete account" hint="Permanent.">
            <DeleteAccountForm paying={billing.canManage && billing.status !== "canceled"} />
          </Section>
        </div>
      </main>
    </>
  );
}
