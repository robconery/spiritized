import Link from "next/link";
import { AppNav, type NavItem } from "@/components/app/nav";
import { Switcher } from "@/components/app/switcher";
import { Mark } from "@/components/site/icons";
import { FACILITY_KINDS } from "@/core/plant/model";
import { ROLES } from "@/core/tenancy/model";
import { wire } from "@/wiring";
import { requireMember } from "../lib/company";
import { switchCompanyAction, switchFacilityAction } from "./actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const m = await requireMember();
  const app = wire();
  const drafts = (await app.draftReader.forOrg(m.org.id)).filter((d) => d.status === "pending").length;
  const items: NavItem[] = [
    { href: "/app", label: "Inbox", badge: drafts, icon: "inbox" },
    { href: "/app/floor", label: "Floor", icon: "floor" },
    { href: "/app/barrels", label: "Barrels", icon: "barrel" },
    ...(m.can("close") ? [{ href: "/app/close", label: "Month close", icon: "close" as const }] : []),
    ...(m.can("invoice") ? [{ href: "/app/invoices", label: "Invoices", icon: "invoice" as const }] : []),
    { href: "/app/ledger", label: "Ledger", icon: "ledger" },
    ...(m.can("setup") ? [{ href: "/app/setup", label: "Setup", icon: "setup" as const }] : []),
    { href: "/app/team", label: "Team", icon: "team" },
    { href: "/app/connect", label: "Connect", icon: "connect" },
    ...(m.companies.length > 1 ? [{ href: "/app/books", label: "All companies", icon: "books" as const }] : []),
  ];
  const mobile: NavItem[] = [
    items[0],
    items[1],
    items[2],
    m.can("invoice") ? { href: "/app/invoices", label: "Invoices", icon: "invoice" } : { href: "/app/ledger", label: "Ledger", icon: "ledger" },
    m.can("close") ? { href: "/app/close", label: "Close", icon: "close" } : { href: "/app/team", label: "Team", icon: "team" },
  ];
  return (
    <div className="min-h-dvh pb-20 lg:pb-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-paper">
        Skip to content
      </a>
      <header className="sticky top-0 z-20 border-b border-line bg-paper/85 backdrop-blur-xl backdrop-saturate-150 print:hidden">
        <div className="mx-auto flex min-h-14 max-w-[1320px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 sm:px-6">
          <Link href="/app" className="group mr-2 flex min-h-11 items-center gap-2.5 rounded-lg font-serif text-[17px] font-semibold tracking-[-0.01em]">
            <span className="transition-transform duration-300 ease-[var(--ease-spring)] group-hover:-rotate-6 group-hover:scale-110">
              <Mark size={28} />
            </span>
            <span className="hidden sm:inline">{app.appName}</span>
          </Link>
          <span aria-hidden className="hidden h-5 w-px bg-line-2 sm:block" />
          {m.companies.length > 1 ? (
            <Switcher action={switchCompanyAction} name="orgId" value={m.org.id} label="Company" options={m.companies.map((c) => ({ value: c.org.id, label: c.org.name }))} />
          ) : (
            <span className="truncate text-sm font-medium">{m.org.name}</span>
          )}
          {m.plant.facilities.length > 1 && m.facility && (
            <Switcher
              action={switchFacilityAction}
              name="facilityId"
              value={m.facility.id}
              label="Facility"
              options={m.plant.facilities.map((f) => ({ value: f.id, label: `${f.name}${f.kind === "dsp" ? "" : ` (${FACILITY_KINDS[f.kind].toLowerCase()})`}` }))}
            />
          )}
          {m.org.sample && <span className="inline-flex items-center gap-1.5 rounded-full bg-spirit/15 px-2.5 py-1 text-xs font-medium text-warn">
              <span aria-hidden className="size-1.5 rounded-full bg-spirit" />
              Sample data
            </span>}
          <div className="ml-auto flex items-center gap-1">
            <span className="hidden text-xs text-ink-3 md:inline">{ROLES[m.role].name}</span>
            <Link href="/help" className="btn-ghost min-h-10 px-3">
              Help
            </Link>
            <Link href="/account" className="btn-ghost min-h-10 px-3" title={m.user.email}>
              Account
            </Link>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-[1320px] gap-8 px-4 py-6 sm:px-6 lg:grid-cols-[208px_minmax(0,1fr)] lg:py-8 print:block print:max-w-none print:p-0">
        <aside className="print:hidden">
          <div className="lg:sticky lg:top-24">
            <AppNav items={items} mobile={mobile} />
          </div>
        </aside>
        <main id="main" className="rise min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
