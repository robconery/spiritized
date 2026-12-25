"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; badge?: number; icon: keyof typeof ICONS };

const ICONS = {
  inbox: "M4 13h4l2 3h4l2-3h4M4 13l2.5-7h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z",
  floor: "M12 3c3 3 5 6 5 9a5 5 0 0 1-10 0c0-3 2-6 5-9z",
  barrel: "M7 3h10c1.5 3 1.5 15 0 18H7C5.5 18 5.5 6 7 3zM6 8h12M6 16h12",
  close: "M5 4h10l4 4v12H5zM14 4v5h5M9 13l2 2 4-4",
  invoice: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3",
  order: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
  cost: "M12 4v16M15.5 7.5c-.8-1-2-1.5-3.5-1.5-2 0-3.5 1-3.5 2.8 0 3.9 7.4 2 7.4 6 0 2-1.7 3.2-3.9 3.2-1.7 0-3.2-.7-4-1.9",
  ledger: "M5 4h14v16H5zM9 4v16M12 9h4M12 13h4",
  setup: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12l2-1-1-3-2 .4-1.2-1.2.4-2-3-1-1 2h-1.6l-1-2-3 1 .4 2L6.8 7.4 5 7l-1 3 2 1v1.6l-2 1 1 3 2-.4 1.2 1.2-.4 2 3 1 1-2h1.6l1 2 3-1-.4-2 1.2-1.2 2 .4 1-3-2-1z",
  team: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M16 11a3 3 0 1 0 0-6M18 15c2 .5 3 2.5 3 5",
  books: "M4 5h7v15H4zM13 5h7v15h-7z",
  ask: "M5 5h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-4 3v-3H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8 10h8M8 13h5",
  // Square and QuickBooks connections, and the tasting room's shelf.
  link: "M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.6-5.7L12 7M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.6 5.7L12 17",
  shelf: "M4 20h16M4 11h16M8 11V7h3v4M14 11V5h3v6M7 20v-5h3v5M14 20v-4h3v4",
  connect: "M9 7V3M15 7V3M7 7h10v4a5 5 0 0 1-10 0zM12 16v5",
};

export function Icon({ name, className = "size-[18px]" }: { name: keyof typeof ICONS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  );
}

const under = (path: string, href: string) => path === href || (href !== "/app" && path.startsWith(`${href}/`));
/** The item for this page: the longest address it sits under, so a page inside another section lights up only its own. */
const activeHref = (path: string, items: NavItem[]) => items.map((i) => i.href).filter((h) => under(path, h)).sort((a, b) => b.length - a.length)[0];

/** The side navigation on a desk, the bottom bar on a phone. */
export function AppNav({ items, mobile }: { items: NavItem[]; mobile: NavItem[] }) {
  const path = usePathname();
  const here = activeHref(path, items);
  return (
    <>
      <nav aria-label="App" className="hidden lg:block">
        <ul className="space-y-0.5">
          {items.map((i) => (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={here === i.href ? "page" : undefined}
                className="group relative flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium text-ink-2 transition-[background-color,color,box-shadow] duration-200 hover:bg-ink/[0.045] hover:text-ink aria-[current=page]:bg-card aria-[current=page]:text-ink aria-[current=page]:shadow-lift"
              >
                <span aria-hidden className="absolute top-1/2 left-0 h-0 w-[3px] -translate-y-1/2 rounded-full bg-accent transition-[height] duration-300 ease-[var(--ease-spring)] group-aria-[current=page]:h-4" />
                <Icon name={i.icon} className="size-[18px] text-ink-3 transition-colors group-hover:text-ink group-aria-[current=page]:text-accent" />
                <span className="flex-1">{i.label}</span>
                {i.badge ? <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[11px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]">{i.badge}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <nav aria-label="App" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 lg:hidden print:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {mobile.map((i) => (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={here === i.href ? "page" : undefined}
                className="group relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-ink-3 transition-colors active:scale-95 aria-[current=page]:text-accent"
              >
                <span className="grid h-7 w-12 place-items-center rounded-full transition-colors duration-200 group-aria-[current=page]:bg-accent/10">
                  <Icon name={i.icon} className="size-5" />
                </span>
                {i.label}
                {i.badge ? <span className="num absolute top-1.5 right-[22%] rounded-full bg-accent px-1 text-[10px] leading-4 font-semibold text-white">{i.badge}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
