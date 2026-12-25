import Link from "next/link";
import { AiBanner, Guide } from "@/components/app/guide";
import { AppNav, type NavItem } from "@/components/app/nav";
import { DeviceGuard } from "@/components/app/outbox/device-guard";
import { ReadOnlyBanner, TrialChip } from "@/components/app/plan-banner";
import { TRIAL_DAYS } from "@/core/billing/model";
import { Switcher } from "@/components/app/switcher";
import { Logo, Mark } from "@/components/site/icons";
import { CONTACT_EMAIL } from "@/components/site/site-footer";
import { FACILITY_KINDS } from "@/core/plant/model";
import { ROLES } from "@/core/tenancy/model";
import { wire } from "@/wiring";
import { aiStatus } from "../lib/ai";
import { requireMember } from "../lib/company";
import { finishTourAction, switchCompanyAction, switchFacilityAction } from "./actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const m = await requireMember();
  const app = wire();
  const [allDrafts, ai, toured] = await Promise.all([app.draftReader.forOrg(m.org.id), aiStatus(m), app.tourSeen.at(m.user.id)]);
  const drafts = allDrafts.filter((d) => d.status === "pending").length;
  const items: NavItem[] = [
    { href: "/app", label: "Inbox", badge: drafts, icon: "inbox" },
    { href: "/app/floor", label: "Floor", icon: "floor" },
    // Ask shows only when the company has AI behind it (D-035).
    ...(ai.ask ? [{ href: "/app/ask", label: "Ask", icon: "ask" as const }] : []),
    { href: "/app/barrels", label: "Barrels", icon: "barrel" },
    ...(m.can("close") ? [{ href: "/app/close", label: "Month close", icon: "close" as const }] : []),
    ...(m.can("invoice") ? [{ href: "/app/orders", label: "Orders", icon: "order" as const }] : []),
    ...(m.can("invoice") ? [{ href: "/app/invoices", label: "Invoices", icon: "invoice" as const }] : []),
    // Square and QuickBooks connections, and the tasting room's shelf.
    ...(m.plant.facilities.some((f) => f.kind === "tasting_room") ? [{ href: "/app/connections/square/shelf", label: "Tasting room", icon: "shelf" as const }] : []),
    ...(m.can("approve") ? [{ href: "/app/connections", label: "Connections", icon: "link" as const }] : []),
    ...(m.can("close") ? [{ href: "/app/costs", label: "Costs", icon: "cost" as const }] : []),
    { href: "/app/ledger", label: "Ledger", icon: "ledger" },
    ...(m.can("setup") ? [{ href: "/app/setup", label: "Setup", icon: "setup" as const }] : []),
    { href: "/app/team", label: "Team", icon: "team" },
    { href: "/app/connect", label: "Connect AI", icon: "connect" },
    ...(m.companies.length > 1 ? [{ href: "/app/books", label: "All companies", icon: "books" as const }] : []),
  ];
  // Phone bar: Ask sits in the middle, under the thumb (D-026). With no AI yet, Connect AI takes its place (D-035).
  const mobile: NavItem[] = [
    items[0],
    items[1],
    ai.ask ? { href: "/app/ask", label: "Ask", icon: "ask" } : { href: "/app/connect", label: "Add AI", icon: "connect" },
    { href: "/app/barrels", label: "Barrels", icon: "barrel" },
    m.can("close") ? { href: "/app/close", label: "Close", icon: "close" } : m.can("invoice") ? { href: "/app/invoices", label: "Invoices", icon: "invoice" } : { href: "/app/ledger", label: "Ledger", icon: "ledger" },
  ];
  return (
    <div className="min-h-dvh pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">
      <DeviceGuard userId={m.user.id} orgId={m.org.id} />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-paper">
        Skip to content
      </a>
      <header className="sticky top-0 z-20 border-b border-line bg-paper/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150 print:hidden">
        <div className="mx-auto flex min-h-14 max-w-[1320px] items-center gap-2 px-4 py-2 sm:gap-3 sm:px-6">
          <Link href="/app" aria-label={`${app.appName} inbox`} className="flex min-h-11 shrink-0 items-center rounded-lg sm:mr-2">
            <span className="sm:hidden">
              <Mark size={30} />
            </span>
            <span className="hidden sm:inline-flex">
              <Logo height={40} alt="" />
            </span>
          </Link>
          <span aria-hidden className="hidden h-5 w-px bg-line-2 sm:block" />
          {m.companies.length > 1 ? (
            <Switcher action={switchCompanyAction} name="orgId" value={m.org.id} label="Company" options={m.companies.map((c) => ({ value: c.org.id, label: c.org.name }))} />
          ) : (
            <span className={`min-w-0 truncate text-sm font-medium ${m.plant.facilities.length > 1 ? "hidden md:inline" : ""}`}>{m.org.name}</span>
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
          {m.org.sample && (
            <span title="Sample data" className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-spirit/15 p-2 text-xs font-medium text-warn sm:px-2.5 sm:py-1">
              <span aria-hidden className="size-1.5 rounded-full bg-spirit" />
              <span className="sr-only sm:not-sr-only">Sample data</span>
            </span>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <TrialChip access={m.access} />
            <span className="hidden text-xs text-ink-3 md:inline">{ROLES[m.role].name}</span>
            {app.isAdminEmail(m.user.email) && (
              <Link href="/admin" className="btn-ghost hidden min-h-10 px-3 sm:inline-flex">
                Admin
              </Link>
            )}
            <Link href="/help" aria-label="Help" className="btn-ghost size-11 px-0 sm:size-auto sm:min-h-10 sm:px-3">
              <svg aria-hidden viewBox="0 0 24 24" className="size-5 sm:hidden" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
                <circle cx="12" cy="12" r="9" />
                <path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.6M12 17h.01" />
              </svg>
              <span className="hidden sm:inline">Help</span>
            </Link>
            <Link href="/account" aria-label="Account" className="btn-ghost size-11 px-0 sm:size-auto sm:min-h-10 sm:px-3" title={m.user.email}>
              <span aria-hidden className="grid size-8 place-items-center rounded-full bg-char font-serif text-sm font-semibold text-paper sm:hidden">
                {(m.user.name || m.user.email).trim().slice(0, 1).toUpperCase()}
              </span>
              <span className="hidden sm:inline">Account</span>
            </Link>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-[1320px] gap-0 px-4 py-6 sm:px-6 lg:grid-cols-[208px_minmax(0,1fr)] lg:gap-8 lg:py-8 print:block print:max-w-none print:p-0">
        <aside className="print:hidden">
          <div className="lg:sticky lg:top-24">
            <AppNav items={items} mobile={mobile} />
          </div>
        </aside>
        <main id="main" className="rise min-w-0">
          <ReadOnlyBanner access={m.access} owner={m.can("billing")} company={m.org.name} trialDays={TRIAL_DAYS} />
          {!ai.connected && m.access.writable && <AiBanner appName={app.appName} />}
          {children}
        </main>
      </div>
      <Guide
        firstName={firstName(m.user.name)}
        company={m.org.name}
        sample={m.org.sample}
        connected={ai.connected}
        autoOpen={!toured}
        email={CONTACT_EMAIL}
        appName={app.appName}
        finish={finishTourAction}
      />
    </div>
  );
}

/** A first name to greet with, or null when the name is really an email or a handle. */
function firstName(name: string | null | undefined) {
  const first = name?.trim().split(/\s+/)[0] ?? "";
  return first && !/[\d@]/.test(first) ? first : null;
}
