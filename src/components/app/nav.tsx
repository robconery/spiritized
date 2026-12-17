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
  ledger: "M5 4h14v16H5zM9 4v16M12 9h4M12 13h4",
  setup: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12l2-1-1-3-2 .4-1.2-1.2.4-2-3-1-1 2h-1.6l-1-2-3 1 .4 2L6.8 7.4 5 7l-1 3 2 1v1.6l-2 1 1 3 2-.4 1.2 1.2-.4 2 3 1 1-2h1.6l1 2 3-1-.4-2 1.2-1.2 2 .4 1-3-2-1z",
  team: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M16 11a3 3 0 1 0 0-6M18 15c2 .5 3 2.5 3 5",
  books: "M4 5h7v15H4zM13 5h7v15h-7z",
  connect: "M9 7V3M15 7V3M7 7h10v4a5 5 0 0 1-10 0zM12 16v5",
};

export function Icon({ name, className = "size-[18px]" }: { name: keyof typeof ICONS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  );
}

const active = (path: string, href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));

/** The side navigation on a desk, the bottom bar on a phone. */
export function AppNav({ items, mobile }: { items: NavItem[]; mobile: NavItem[] }) {
  const path = usePathname();
  return (
    <>
      <nav aria-label="App" className="hidden lg:block">
        <ul className="space-y-0.5">
          {items.map((i) => (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={active(path, i.href) ? "page" : undefined}
                className="flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-ink-2 transition-colors hover:bg-sunk hover:text-ink aria-[current=page]:bg-card aria-[current=page]:text-ink aria-[current=page]:shadow-lift"
              >
                <Icon name={i.icon} />
                <span className="flex-1">{i.label}</span>
                {i.badge ? <span className="num rounded-full bg-warn/15 px-1.5 py-0.5 text-[11px] font-semibold text-warn">{i.badge}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <nav aria-label="App" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 backdrop-blur lg:hidden print:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {mobile.map((i) => (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={active(path, i.href) ? "page" : undefined}
                className="relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-ink-3 aria-[current=page]:text-accent"
              >
                <Icon name={i.icon} className="size-5" />
                {i.label}
                {i.badge ? <span className="num absolute top-1.5 right-[22%] rounded-full bg-warn px-1 text-[10px] leading-4 font-semibold text-white">{i.badge}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
