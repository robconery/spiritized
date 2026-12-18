import Link from "next/link";
import { redirect } from "next/navigation";
import { Vessel } from "@/components/app/vessel";
import { Mark } from "@/components/site/icons";
import { wire } from "@/wiring";
import { getUser } from "../lib/session";
import { SignInForm } from "./sign-in-form";

export const metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next: raw } = await searchParams;
  const next = raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/app";
  if (await getUser()) redirect(next);
  const { appName } = wire();
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <section aria-hidden className="relative isolate hidden overflow-hidden bg-char p-12 text-paper lg:flex lg:flex-col">
        <div className="hero-glow absolute inset-0 -z-10" />
        <Link href="/" tabIndex={-1} className="flex items-center gap-2.5 font-serif text-xl font-semibold">
          <Mark size={30} />
          {appName}
        </Link>
        <div className="mt-auto">
          <div className="flex h-56 items-end gap-4">
            {[0.38, 0.72, 0.55, 0.9, 0.64].map((f, n) => (
              <Vessel key={n} fill={f} tone="dark" className={`w-9 ${["h-40", "h-56", "h-48", "h-52", "h-44"][n]}`} />
            ))}
          </div>
          <p className="mt-10 max-w-md font-serif text-[40px] leading-[1.08] font-semibold tracking-[-0.03em]">The month closes when you say so.</p>
          <p className="mt-4 max-w-sm text-paper/65">Agents draft it. You approve each draft, and every number opens the entries behind it.</p>
        </div>
      </section>
      <section className="grid place-items-center px-5 py-12">
        <div className="rise w-full max-w-sm">
          <Link href="/" className="mb-10 flex items-center justify-center gap-2.5 font-serif text-xl font-semibold tracking-tight lg:hidden">
            <Mark size={28} />
            {appName}
          </Link>
          <h1 className="font-serif text-[34px] leading-tight font-semibold tracking-[-0.025em]">Sign in</h1>
          <p className="mt-2 text-ink-2">New here? Signing in makes your account, and the sample distillery is ready to explore.</p>
          {error && (
            <p role="alert" className="mt-4 rounded-xl bg-bad/5 px-3 py-2 text-sm text-bad">
              That sign-in didn&apos;t work. Try again, or use your email.
            </p>
          )}
          <SignInForm providers={wire().oauthProviders} next={next} />
          <p className="mt-10 text-center text-xs text-ink-3">
            <Link href="/privacy" className="underline-offset-4 hover:text-ink hover:underline">
              Privacy
            </Link>{" "}
            ·{" "}
            <Link href="/terms" className="underline-offset-4 hover:text-ink hover:underline">
              Terms
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
