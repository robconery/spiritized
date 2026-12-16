import Link from "next/link";
import { Header } from "@/components/header";
import { planById } from "@/billing/plans";
import { wire } from "@/wiring";
import { requireUser } from "../lib/session";

export const metadata = { title: "Dashboard" };

// The signed-in home. This is where your app goes.
export default async function Dashboard() {
  const user = await requireUser();
  const billing = await wire().billingSummary.forUser(user.id);
  const plan = planById(billing.planId);
  const first = user.name?.split(" ")[0];
  return (
    <>
      <Header signedIn email={user.email} />
      <main className="mx-auto max-w-5xl px-5 py-10">
        <h1 className="text-2xl font-semibold tracking-tight">{first ? `Hi, ${first}` : "Welcome"}</h1>
        <p className="mt-1 text-sm text-ink-2">
          You&apos;re on the {plan.name} plan.{" "}
          <Link href="/account" className="text-accent hover:text-accent-2">
            Manage your account
          </Link>
        </p>

        <div className="mt-8 grid min-h-80 place-items-center rounded-xl border border-dashed border-line-2 bg-card p-10 text-center">
          <div className="max-w-md">
            <p className="text-lg font-semibold">Your app goes here</p>
            <p className="mt-2 text-sm text-ink-2">
              This page is <code className="font-mono text-xs">src/app/dashboard/page.tsx</code>. Only signed-in people can see it. Ask
              Claude Code to build your first feature and it will follow the skills in <code className="font-mono text-xs">.claude/</code>.
            </p>
          </div>
        </div>
      </main>
    </>
  );
}
