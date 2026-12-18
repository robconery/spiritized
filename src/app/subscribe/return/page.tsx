import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckoutNotFinished } from "@/core/billing/model";
import { wire } from "@/wiring";
import { requireMember } from "../../lib/company";

export const metadata = { title: "Starting your trial" };

/** Where Stripe sends the owner after the embedded checkout. Records the trial at once, then opens the app. */
export default async function SubscribeReturn({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  await requireMember();
  const { session_id } = await searchParams;
  let done = false;
  try {
    await wire().confirmCheckout.execute({ sessionId: session_id ?? "" });
    done = true;
  } catch (err) {
    if (!(err instanceof CheckoutNotFinished)) throw err;
  }
  if (done) redirect("/app/setup?welcome=1&trial=started");
  return (
    <main id="main" className="mx-auto grid min-h-dvh max-w-md place-items-center px-5 text-center">
      <div>
        <h1 className="font-serif text-3xl font-semibold tracking-[-0.02em]">Still finishing with Stripe</h1>
        <p className="mt-3 text-ink-2">The payment didn&apos;t go through, or Stripe hasn&apos;t confirmed it yet. Nothing has been charged.</p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href="/subscribe" className="btn-primary">
            Try again
          </Link>
          <Link href="/app" className="btn-secondary">
            Open the app
          </Link>
        </div>
      </div>
    </main>
  );
}
