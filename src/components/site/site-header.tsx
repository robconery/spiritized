import Link from "next/link";
import { getUser } from "@/app/lib/session";
import { wire } from "@/wiring";
import { Mark } from "./icons";
import { MobileMenu } from "./mobile-menu";

const NAV = [
  { href: "/#how", label: "How it works" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/about", label: "About" },
  { href: "/help", label: "Help" },
] as const;

/** The public pages' top bar. Signed-in visitors get a way back into the app instead of Sign in. */
export async function SiteHeader({ tone = "light" }: { tone?: "light" | "dark" } = {}) {
  const dark = tone === "dark";
  const { appName } = wire();
  const user = await getUser();
  const action = user ? { href: "/app", label: "Open the app" } : { href: "/sign-in", label: "Sign in" };

  return (
    <header className={`sticky top-0 z-30 border-b backdrop-blur-xl backdrop-saturate-150 ${dark ? "dark-bar border-white/10 bg-char/95 text-paper" : "border-line bg-paper/85"}`}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-3 focus:shadow-lift-hi"
      >
        Skip to content
      </a>
      <div className="relative mx-auto flex h-16 max-w-6xl items-center gap-6 px-5 sm:px-8">
        <Link href="/" className={`group -ml-2 flex min-h-11 items-center gap-2.5 rounded-lg px-2 font-serif text-lg font-semibold tracking-tight ${dark ? "text-paper" : "text-ink"}`}>
          <span className="transition-transform duration-300 ease-[var(--ease-spring)] group-hover:-rotate-6 group-hover:scale-110">
            <Mark size={26} />
          </span>
          {appName}
        </Link>
        <nav aria-label="Main" className="hidden flex-1 items-center gap-1 md:flex">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className={`btn-ghost px-3 ${dark ? "text-paper/75 hover:bg-white/10 hover:text-paper" : ""}`}>
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto hidden md:block">
          <Link href={action.href} className={user || dark ? "btn-primary" : "btn-secondary"}>
            {action.label}
          </Link>
        </div>
        <div className="ml-auto md:hidden">
          <MobileMenu>
            <nav aria-label="Main" className="flex flex-col">
              {NAV.map((item) => (
                <Link key={item.href} href={item.href} className="flex min-h-12 items-center border-b border-line text-base text-ink">
                  {item.label}
                </Link>
              ))}
              <Link href={action.href} className="btn-primary mt-4 w-full">
                {action.label}
              </Link>
            </nav>
          </MobileMenu>
        </div>
      </div>
    </header>
  );
}
