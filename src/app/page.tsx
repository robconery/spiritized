import Link from "next/link";
import { PLANS } from "@/billing/plans";
import { Header } from "@/components/header";
import { wire } from "@/wiring";
import { getUser } from "./lib/session";

// The public front page. Replace the words with your own pitch.
export default async function Home() {
  const user = await getUser();
  return (
    <>
      <Header signedIn={Boolean(user)} email={user?.email} />
      <main className="mx-auto max-w-5xl px-5">
        <section className="py-20 sm:py-28">
          <p className="text-sm font-medium text-accent">{wire().appName}</p>
          <h1 className="mt-3 max-w-2xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            One sentence that says what your app does and who it is for.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-ink-2 text-pretty">
            A second line with the result people get. Keep it short. The sign-in, billing and account pages already work, so this is
            the part you write.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={user ? "/dashboard" : "/sign-in"} className="btn-primary h-11 px-5">
              {user ? "Open the app" : "Get started"}
            </Link>
            <a href="#pricing" className="btn-secondary h-11 px-5">
              See pricing
            </a>
          </div>
        </section>

        <section id="pricing" className="border-t border-line py-16">
          <h2 className="text-2xl font-semibold tracking-tight">Pricing</h2>
          <p className="mt-2 text-ink-2">
            Plans live in <code className="font-mono text-sm">src/billing/plans.ts</code>.
          </p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {PLANS.map((plan) => (
              <div key={plan.id} className="card p-6">
                <h3 className="font-semibold">{plan.name}</h3>
                <p className="mt-2">
                  <span className="text-3xl font-semibold tracking-tight">{plan.price}</span>{" "}
                  <span className="text-sm text-ink-3">{plan.period}</span>
                </p>
                <ul className="mt-5 space-y-2 text-sm text-ink-2">
                  {plan.features.map((f) => (
                    <li key={f} className="flex gap-2">
                      <span aria-hidden className="text-good">✓</span>
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </main>
      <footer className="border-t border-line py-8 text-center text-sm text-ink-3">© {new Date().getFullYear()} {wire().appName}</footer>
    </>
  );
}
