import Link from "next/link";
import { wire } from "@/wiring";
import { Mark } from "./icons";

const LINKS = [
  { href: "/about", label: "About" },
  { href: "/help", label: "Help" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
] as const;

export const CONTACT_EMAIL = "hello@spiritized.example";

/** The public pages' footer. */
export function SiteFooter() {
  const { appName } = wire();
  return (
    <footer className="bg-char text-paper">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1fr_auto]">
        <div>
          <div className="flex items-center gap-2.5 font-serif text-lg font-semibold">
            <span className="inline-flex rounded-[7px] ring-1 ring-paper/30">
              <Mark />
            </span>
            {appName}
          </div>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-paper/70">
            The back office for US craft distilleries. Agents draft the month. You approve each draft and file in Pay.gov.
          </p>
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="mt-4 inline-flex min-h-11 items-center text-sm text-paper underline decoration-paper/30 underline-offset-4 transition-colors hover:decoration-paper"
          >
            {CONTACT_EMAIL}
          </a>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-2 gap-y-1 md:flex-col md:items-end">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm text-paper/80 transition-colors hover:bg-paper/10 hover:text-paper md:-mr-3"
            >
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="border-t border-paper/10">
        <p className="mx-auto max-w-6xl px-5 py-5 text-xs text-paper/60 sm:px-8">
          © {new Date().getFullYear()} {appName}. Not affiliated with the Alcohol and Tobacco Tax and Trade Bureau. You review and file your own reports.
        </p>
      </div>
    </footer>
  );
}
