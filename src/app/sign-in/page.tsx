import Link from "next/link";
import { redirect } from "next/navigation";
import { wire } from "@/wiring";
import { getUser } from "../lib/session";
import { SignInForm } from "./sign-in-form";

export const metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next: raw } = await searchParams;
  const next = raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/app";
  if (await getUser()) redirect(next);
  return (
    <main className="grid min-h-dvh place-items-center px-5 py-12">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 block text-center font-semibold tracking-tight">
          {wire().appName}
        </Link>
        <div className="card p-6 sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-1 text-sm text-ink-2">New here? Signing in makes your account.</p>
          {error && (
            <p role="alert" className="mt-4 rounded-lg bg-bad/5 px-3 py-2 text-sm text-bad">
              That sign-in didn&apos;t work. Try again, or use your email.
            </p>
          )}
          <SignInForm providers={wire().oauthProviders} next={next} />
        </div>
      </div>
    </main>
  );
}
