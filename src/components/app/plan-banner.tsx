import Link from "next/link";
import type { Access } from "@/core/billing/model";

/** The trial countdown in the app header (D-038). Warm in the last two days. */
export function TrialChip({ access }: { access: Access }) {
  if (access.state !== "trial" || access.daysLeft === null) return null;
  const late = access.daysLeft <= 2;
  const left = access.daysLeft === 0 ? "ends today" : `${access.daysLeft} day${access.daysLeft === 1 ? "" : "s"} left`;
  return (
    <Link
      href="/account"
      title="Your free trial. Billing is on the account page."
      className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors ${late ? "bg-accent/10 text-accent hover:bg-accent/15" : "bg-sunk text-ink-2 hover:bg-sunk-2"}`}
    >
      <span className="hidden sm:inline">Trial ·</span>
      <span className="num">{left}</span>
    </Link>
  );
}

/** Shown on every app page while a company is read-only: no trial yet, or the plan ended (D-038). */
export function ReadOnlyBanner({ access, owner, company, trialDays }: { access: Access; owner: boolean; company: string; trialDays: number }) {
  if (access.state !== "unpaid" && access.state !== "lapsed") return null;
  const unpaid = access.state === "unpaid";
  return (
    <section aria-label="Plan" className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[18px] bg-char px-5 py-4 text-paper shadow-lift sm:px-6">
      <div className="min-w-0">
        <p className="font-serif text-lg font-semibold">{unpaid ? `Start your ${trialDays}-day trial` : `${company} is read-only`}</p>
        <p className="mt-0.5 text-sm text-paper/70">
          {unpaid
            ? `Pick your size and add a card. Nothing is charged for ${trialDays} days. Until then you can look around but not log work.`
            : "Your plan ended. Everything is still here and you can export it. Pick a size to keep logging."}
          {!owner && " The owner can do this from the account page."}
        </p>
      </div>
      {owner && (
        <Link href="/subscribe" className="btn-primary shrink-0">
          {unpaid ? "Start the trial" : "Pick your size"}
        </Link>
      )}
    </section>
  );
}
