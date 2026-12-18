import Link from "next/link";
import { wire } from "@/wiring";
import { Mark } from "./icons";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/#how", label: "How it works" },
      { href: "/#pricing", label: "Founding pricing" },
      { href: "/help#connect", label: "Connect Claude or ChatGPT" },
      { href: "/sign-in", label: "Sign in" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/help", label: "Help" },
      { href: "https://bigwave.style", label: "Big Wave Innovations" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
    ],
  },
] as const;

export const CONTACT_EMAIL = "hello@proofline.example";

/** Big Wave's own colours, kept to the band that carries its name (D-024). */
const BW = { green: "#0E4633", cream: "#FBEFDC", orange: "#C9573A" };

/** The public pages' footer: Proofline's links, then the Big Wave band. */
export function SiteFooter() {
  const { appName } = wire();
  return (
    <footer>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&display=swap" precedence="default" />
      <div className="bg-char text-paper">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[1.3fr_2fr]">
          <div>
            <div className="flex items-center gap-2.5 font-serif text-xl font-semibold">
              <span className="inline-flex rounded-[7px] ring-1 ring-paper/30">
                <Mark size={28} />
              </span>
              {appName}
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-paper/70">
              The back office for US craft distilleries. Grant logs the floor from his phone, the agents draft the month, and you approve every draft before anything is filed.
            </p>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="mt-5 inline-flex min-h-11 items-center text-sm text-paper underline decoration-paper/30 underline-offset-4 transition-colors hover:decoration-paper"
            >
              {CONTACT_EMAIL}
            </a>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {COLUMNS.map((c) => (
              <div key={c.title}>
                <p className="text-xs font-medium tracking-[0.12em] text-paper/50 uppercase">{c.title}</p>
                <ul className="mt-3 space-y-0.5">
                  {c.links.map((l) => (
                    <li key={l.href}>
                      {l.href.startsWith("http") ? (
                        <a href={l.href} className="-ml-2 inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-paper/80 transition-colors hover:bg-paper/10 hover:text-paper">
                          {l.label}
                        </a>
                      ) : (
                        <Link href={l.href} className="-ml-2 inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-paper/80 transition-colors hover:bg-paper/10 hover:text-paper">
                          {l.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="border-t border-paper/10">
          <p className="mx-auto max-w-6xl px-5 py-5 text-xs leading-relaxed text-paper/55 sm:px-8">
            © {new Date().getFullYear()} Big Wave Innovations. {appName} is not affiliated with the Alcohol and Tobacco Tax and Trade Bureau. You review and file your own reports.
          </p>
        </div>
      </div>

      <div style={{ background: BW.green, color: BW.cream }}>
        <a
          href="https://bigwave.style"
          className="group mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-6 sm:px-8"
          aria-label="A Big Wave property. Visit Big Wave Innovations"
        >
          <span className="flex items-center gap-3.5">
            <img src="/brand/bigwave.png" alt="" width={40} height={40} className="size-10 rounded-full bg-[#FBEFDC]" />
            <span>
              <span className="block text-[11px] font-medium tracking-[0.16em] uppercase opacity-70">A Big Wave property</span>
              <span className="block text-lg leading-tight font-semibold" style={{ fontFamily: "Fraunces, Georgia, serif" }}>
                Big Wave Innovations
              </span>
            </span>
          </span>
          <span className="flex items-center gap-2 text-sm opacity-80 transition-opacity group-hover:opacity-100">
            Made on Oʻahu for businesses on every island
            <span aria-hidden className="inline-block transition-transform group-hover:translate-x-0.5" style={{ color: BW.orange }}>
              →
            </span>
          </span>
        </a>
      </div>
    </footer>
  );
}
