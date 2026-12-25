import Link from "next/link";
import { redirect } from "next/navigation";
import { FOUNDING_LOCK_YEARS, FOUNDING_PLANS, FULL_PLANS } from "@/billing/plans";
import { Logo } from "@/components/site/icons";
import { CONTACT_EMAIL } from "@/components/site/site-footer";
import { HOLD_MINUTES, TRIAL_DAYS } from "@/core/billing/model";
import { wire } from "@/wiring";
import { requireMember } from "../lib/company";
import { startTrialAction } from "./actions";
import { TrialCheckout } from "./checkout";

export const metadata = { title: "Start your trial" };

const DAY = 86_400_000;
const longDate = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "Pacific/Honolulu" });

/** Pick a size and start the 7-day trial with a card, in Stripe's checkout inside the page (D-038). */
export default async function Subscribe({ searchParams }: { searchParams: Promise<{ plan?: string; welcome?: string }> }) {
  const m = await requireMember();
  if (m.org.sample) redirect("/welcome");
  if (m.access.writable) redirect("/account");
  const app = wire();
  const { plan: wanted, welcome } = await searchParams;
  // The first ten paying distilleries get the founding price; after them, the full price (D-041).
  const offer = await app.foundingOffer(m.org.id);
  const sizes = offer.open ? FOUNDING_PLANS : FULL_PLANS;
  const chosen = sizes.find((p) => p.id === wanted) ?? null;
  const lapsed = m.access.state === "lapsed";
  const publishableKey = app.billingReady ? app.stripePublishableKey : null;
  // Rob's invite can give a longer trial (D-039).
  const trialDays = (await app.adminInviteFor(m.org.id))?.trialDays ?? TRIAL_DAYS;
  const chargeOn = longDate(new Date(app.now().getTime() + trialDays * DAY));

  return (
    <main id="main" className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
      <Link href="/app" className="inline-flex min-h-11 items-center" aria-label={`${app.appName} home`}>
        <Logo height={40} alt="" />
      </Link>

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14">
        <section aria-labelledby="h" className="min-w-0">
          {welcome && <p className="text-sm font-medium text-good">{m.org.name} is set up.</p>}
          <h1 id="h" className="mt-2 font-serif text-[34px] leading-[1.1] font-semibold tracking-[-0.02em] text-balance sm:text-[42px]">
            {lapsed ? "Pick your size to keep logging" : `Try ${app.appName} free for ${trialDays} days`}
          </h1>
          <p className="mt-3 max-w-md text-ink-2 text-pretty">
            {lapsed
              ? `${m.org.name} is read-only. Everything is still there. Pick a size and it opens again today.`
              : "Pick the size that fits the proof gallons you make in a year."}
          </p>
          <p className="mt-3 max-w-md text-sm text-ink-2 text-pretty">
            {offer.open ? (
              <>
                <b className="num font-semibold text-ink">
                  {offer.left} of {offer.total}
                </b>{" "}
                founding places left. Yours is locked for {FOUNDING_LOCK_YEARS} years. After the last place, new distilleries pay the full price.
              </>
            ) : offer.left > 0 ? (
              `Someone is checking out with the last founding place, so these are the full prices. If they don't finish, it opens again within ${HOLD_MINUTES} minutes.`
            ) : (
              `All ${offer.total} founding places are taken, so these are the full prices.`
            )}
          </p>

          {!m.can("billing") ? (
            <p className="mt-8 rounded-[14px] bg-sunk px-4 py-3 text-sm text-ink-2">Only the owner of {m.org.name} can start the plan. Ask them to sign in and open Billing.</p>
          ) : (
            <>
              <fieldset className="mt-8">
                <legend className="lbl">Your size</legend>
                <ul className="mt-3 grid gap-2.5">
                  {sizes.map((p, n) => {
                    const on = chosen?.id === p.id;
                    return (
                      <li key={p.id}>
                        <Link
                          href={`/subscribe?plan=${p.id}`}
                          scroll={false}
                          aria-current={on ? "true" : undefined}
                          className={`flex min-h-16 items-center justify-between gap-4 rounded-[14px] px-4 py-3 transition-[background-color,box-shadow] duration-200 ${
                            on ? "bg-card shadow-[0_0_0_2px_var(--color-ink)]" : "bg-card shadow-lift hover:shadow-lift-hi"
                          }`}
                        >
                          <span className="flex items-center gap-3">
                            <span aria-hidden className={`grid size-5 place-items-center rounded-full ring-2 ${on ? "ring-ink" : "ring-line-2"}`}>
                              {on && <span className="size-2.5 rounded-full bg-ink" />}
                            </span>
                            <span className="text-sm font-semibold">{p.size}</span>
                          </span>
                          <span className="num shrink-0 text-sm">
                            <b className="text-base font-semibold">{p.price}</b> <span className="text-ink-3">/ month</span>
                            {offer.open && <span className="block text-right text-xs text-ink-3">full price {FULL_PLANS[n]?.price}</span>}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </fieldset>

              <ol aria-label="What happens" className="mt-8 grid gap-3 text-sm text-ink-2">
                {(lapsed
                  ? ["Add your card. You're charged today, then monthly.", "Logging opens again straight away.", "Change size or cancel any time under Billing."]
                  : [
                      `Add your card today. Nothing is charged for ${trialDays} days.`,
                      "We email you three days before the trial ends.",
                      `If you stay, the first charge is on ${chargeOn}. Cancel any time before that and you pay nothing.`,
                    ]
                ).map((t, i) => (
                  <li key={t} className="flex gap-3">
                    <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-char text-xs font-semibold text-paper">{i + 1}</span>
                    <span className="pt-0.5">{t}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-6 text-xs text-ink-3">
                One plan covers the whole distillery and everyone on its team. Questions? <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-2">{CONTACT_EMAIL}</a>
              </p>
            </>
          )}
        </section>

        <section aria-label="Payment" className="min-w-0">
          {!m.can("billing") ? null : !publishableKey ? (
            <p className="rounded-[14px] bg-sunk px-4 py-3 text-sm text-ink-2">Payments aren&apos;t switched on yet. Write to {CONTACT_EMAIL} and Rob will set you up.</p>
          ) : chosen ? (
            <TrialCheckout publishableKey={publishableKey} planId={chosen.id} start={startTrialAction} />
          ) : (
            <div className="grid min-h-[320px] place-items-center rounded-[18px] border border-dashed border-line-2 px-8 text-center lg:min-h-[560px]">
              <p className="max-w-xs text-sm text-ink-3">Pick your size and the card form opens here. Payments go straight to Stripe.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
