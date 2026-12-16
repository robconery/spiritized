import Link from "next/link";
import { wire } from "@/wiring";

/** Top bar. Signed in: links to the app and the account page. Signed out: a sign-in link. */
export function Header({ signedIn, email }: { signedIn: boolean; email?: string }) {
  const { appName } = wire();
  return (
    <header className="border-b border-line bg-card">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-5">
        <Link href={signedIn ? "/dashboard" : "/"} className="flex items-center gap-2 font-semibold tracking-tight">
          <span aria-hidden className="grid size-6 place-items-center rounded-md bg-ink text-[11px] font-bold text-white">
            {appName.slice(0, 1).toUpperCase()}
          </span>
          {appName}
        </Link>
        <nav className="flex items-center gap-1 text-sm">
          {signedIn ? (
            <>
              <Link href="/dashboard" className="rounded-md px-3 py-1.5 text-ink-2 hover:bg-sunk hover:text-ink">
                Dashboard
              </Link>
              <Link href="/account" className="rounded-md px-3 py-1.5 text-ink-2 hover:bg-sunk hover:text-ink" title={email}>
                Account
              </Link>
            </>
          ) : (
            <Link href="/sign-in" className="btn-secondary h-8 px-3">
              Sign in
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
