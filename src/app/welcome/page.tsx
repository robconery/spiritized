import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, Submit } from "@/components/app/action-form";
import { Field } from "@/components/app/fields";
import { wire } from "@/wiring";
import { createCompanyAction, exploreSampleAction } from "../app/actions";
import { requireUser } from "../lib/session";

export const metadata = { title: "Welcome" };

export default async function Welcome() {
  const user = await requireUser();
  const app = wire();
  await app.acceptInvites.execute({ userId: user.id, email: user.email });
  const mine = await app.myCompanies.forUser(user.id);
  if (mine.some((c) => !c.org.sample)) redirect("/app");
  return (
    <main id="main" className="mx-auto max-w-5xl px-5 py-12 sm:py-16">
      <Link href="/" className="font-semibold tracking-tight">
        {app.appName}
      </Link>
      <h1 className="mt-10 max-w-2xl font-serif text-4xl leading-[1.1] font-semibold tracking-[-0.02em] sm:text-5xl">Set up your distillery, or look around a sample one first.</h1>
      <p className="mt-4 max-w-xl text-ink-2">
        Signed in as {user.email}. If someone on your team invited you, ask them to use this address and you&apos;ll join their company the next time you open this page.
      </p>
      <ol aria-label="Getting set up" className="mt-8 grid max-w-3xl gap-3 sm:grid-cols-3">
        {[
          { title: "Set up your distillery", body: "A name, your permit number and your size. 7 days free." },
          { title: "Hook up your AI", body: `Connect Claude, ChatGPT or another assistant with the ${app.appName} connector.` },
          { title: "Take the quick tour", body: "A one-minute walk around. Help is always in the corner after that." },
        ].map((s, i) => (
          <li key={s.title} className={`flex gap-3 rounded-[14px] p-4 ${i === 1 ? "bg-spirit/15 ring-1 ring-spirit/40" : "bg-sunk/70"}`}>
            <span className="num grid size-7 shrink-0 place-items-center rounded-full bg-char text-xs font-semibold text-paper">{i + 1}</span>
            <span>
              <b className="block text-sm font-semibold">{s.title}</b>
              <span className="mt-0.5 block text-xs leading-relaxed text-ink-2">{s.body}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink-2">
        <b className="font-semibold text-ink">{app.appName} is made to work with your AI.</b> Until you hook it up in step 2, {app.appName} won&apos;t work the way it&apos;s meant to. Questions along the way?{" "}
        <Link href="/help" className="font-medium text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent">
          Help is here
        </Link>{" "}
        any time.
      </p>
      <div className="mt-10 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section className="card p-6 sm:p-8" aria-labelledby="mine">
          <h2 id="mine" className="font-serif text-xl font-semibold">
            Your distillery
          </h2>
          <p className="mt-1 text-sm text-ink-2">You can add more facilities later: a second distillery, a tasting room, a warehouse.</p>
          <ActionForm action={createCompanyAction} className="mt-6 grid gap-4 sm:grid-cols-2">
            <Field label="Company name" className="sm:col-span-2">
              <input name="name" required className="field" placeholder="Example: Kiawe Hollow Distillers" autoComplete="organization" />
            </Field>
            <Field label="First facility">
              <input name="facility" className="field" defaultValue="Distillery" />
            </Field>
            <Field label="TTB registry number" hint="On your DSP permit. You can add it later.">
              <input name="registry" className="field" placeholder="DSP-HI-15012" />
            </Field>
            <Field label="Where it is" className="sm:col-span-2" hint="Printed on your invoices.">
              <input name="location" className="field" placeholder="Kauaʻi, Hawaii" />
            </Field>
            <div className="sm:col-span-2">
              <Submit pendingText="Setting up…">Set up my distillery</Submit>
            </div>
          </ActionForm>
        </section>
        <section className="flex flex-col rounded-[14px] bg-char p-6 text-paper sm:p-8" aria-labelledby="sample">
          <h2 id="sample" className="font-serif text-xl font-semibold">
            The sample distillery
          </h2>
          <p className="mt-2 text-sm text-paper/75">
            Seven months of made-up activity: mashes fermenting, barrels aging, invoices out, and last month waiting on four agent drafts. Approve them and watch the month become ready to close.
          </p>
          <ul className="mt-5 space-y-2 text-sm text-paper/85">
            <li>40 barrels across four racks</li>
            <li>Four fermenters, a pot still, receivers and proofing tanks</li>
            <li>Six filed months for comparison</li>
          </ul>
          <form action={exploreSampleAction} className="mt-auto pt-8">
            <button className="btn min-h-11 w-full bg-paper text-ink hover:bg-sunk">Explore the sample</button>
          </form>
        </section>
      </div>
    </main>
  );
}
