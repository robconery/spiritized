import { ActionForm, Submit } from "./action-form";
import { dayYear } from "./fields";
import { connectAccountAction, disconnectAccountAction } from "@/app/app/connections/actions";
import type { Connection, Provider } from "@/core/connections/model";

/** Server pieces shared by the Square and QuickBooks pages. */
export type Tone = "good" | "warn" | "bad" | "idle";
const TONES: Record<Tone, string> = { good: "bg-good/10 text-good", warn: "bg-spirit/20 text-warn", bad: "bg-bad/10 text-bad", idle: "bg-sunk text-ink-3" };
const DOTS: Record<Tone, string> = { good: "bg-good", warn: "bg-spirit", bad: "bg-bad", idle: "bg-ink-4" };

export function Chip({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap ${TONES[tone]}`}>
      <span aria-hidden className={`size-1.5 rounded-full ${DOTS[tone]}`} />
      {children}
    </span>
  );
}

/** Where a connection stands, in two or three words. */
export function connectionState(on: boolean, c: Connection | null, env: string | null, confirmed: boolean): { tone: Tone; label: string } {
  if (!on) return { tone: "idle", label: "Not switched on yet" };
  if (!c || c.env !== env) return { tone: "idle", label: "Not connected" };
  if (c.broken) return { tone: "bad", label: "Connect again" };
  return confirmed ? { tone: "good", label: "Connected" } : { tone: "warn", label: "Setup to finish" };
}

/** A line the provider or the sign-in left for the person. */
export function Notice({ tone, title, children }: { tone: "bad" | "warn" | "idle"; title?: string; children: React.ReactNode }) {
  return (
    <div role={tone === "bad" ? "alert" : "status"} className={`mt-6 rounded-[14px] px-5 py-4 text-sm ${tone === "bad" ? "bg-bad/10 text-bad" : tone === "warn" ? "bg-spirit/15 text-warn" : "bg-sunk text-ink-2"}`}>
      {title && <p className="font-semibold">{title}</p>}
      <div className={title ? "mt-0.5" : ""}>{children}</div>
    </div>
  );
}

export function NotSwitchedOn({ name, meanwhile }: { name: string; meanwhile: React.ReactNode }) {
  return (
    <section aria-labelledby="off-h" className="card mt-6 max-w-2xl p-6 sm:p-7">
      <Chip tone="idle">Not switched on yet</Chip>
      <h2 id="off-h" className="mt-4 font-serif text-[22px] leading-tight font-semibold tracking-[-0.015em]">
        {name} isn&apos;t switched on yet
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-2">The {name} connection is built and waiting to be turned on. A Connect button shows up here once it is. You don&apos;t have to do anything.</p>
      <div className="mt-4 border-t border-line pt-4 text-sm leading-relaxed text-ink-2">{meanwhile}</div>
    </section>
  );
}

/** Before connecting: what it does, what it can see, and the button. */
export function ConnectCard({ provider, name, title, points, canSetup, again }: { provider: Provider; name: string; title: string; points: string[]; canSetup: boolean; again?: boolean }) {
  return (
    <section aria-labelledby="connect-h" className="card mt-6 max-w-2xl p-6 sm:p-7">
      <h2 id="connect-h" className="font-serif text-[22px] leading-tight font-semibold tracking-[-0.015em]">
        {title}
      </h2>
      <ul className="mt-4 space-y-2.5 text-sm text-ink-2">
        {points.map((p) => (
          <li key={p} className="flex gap-3">
            <svg aria-hidden viewBox="0 0 24 24" className="mt-0.5 size-4 shrink-0 text-good" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            <span>{p}</span>
          </li>
        ))}
      </ul>
      {canSetup ? (
        <ActionForm action={connectAccountAction} keep className="mt-6">
          <input type="hidden" name="provider" value={provider} />
          <Submit className="btn-primary w-full sm:w-auto" pendingText={`Opening ${name}…`}>
            {again ? `Connect ${name} again` : `Connect ${name}`}
          </Submit>
        </ActionForm>
      ) : (
        <p className="mt-6 text-sm text-ink-3">An owner connects {name}.</p>
      )}
    </section>
  );
}

/** Who connected it, against which account, and the way out. */
export function ConnectionFoot({ provider, name, c, canSetup, account, note }: { provider: Provider; name: string; c: Connection; canSetup: boolean; account: string; note?: React.ReactNode }) {
  return (
    <section aria-label={`${name} connection`} className="mt-10 flex flex-wrap items-start justify-between gap-4 border-t border-line pt-5 text-[13px] text-ink-3">
      <div className="min-w-0 max-w-[60ch] space-y-1">
        <p>
          Connected by {c.connectedBy} on {dayYear(c.connectedAt)}. {account} <span className="num">{c.externalId}</span>
          {c.env === "sandbox" && " (sandbox, for testing)"}
        </p>
        {note && <p>{note}</p>}
      </div>
      {canSetup && (
        <details className="shrink-0">
          <summary className="btn-ghost min-h-11 list-none px-3 text-bad [&::-webkit-details-marker]:hidden">Disconnect</summary>
          <ActionForm action={disconnectAccountAction} keep className="mt-2 max-w-xs rounded-xl bg-sunk p-4 text-ink-2">
            <input type="hidden" name="provider" value={provider} />
            <p className="mb-3">Proofline loses access to {name} right away. What&apos;s already recorded stays in both places.</p>
            <Submit className="btn-danger" pendingText="Disconnecting…">
              Disconnect {name}
            </Submit>
          </ActionForm>
        </details>
      )}
    </section>
  );
}

const BOTTLE = "M9.2 1.5h5.6v2.2h-.7v5.1c0 1.5 4.4 2.6 4.4 6.4v21.3a2 2 0 0 1-2 2H7.5a2 2 0 0 1-2-2V15.2c0-3.8 4.4-4.9 4.4-6.4V3.7h-.7z";

/** Bottles on a shelf: sealed ones full, the open one at its real level. */
export function Bottles({ sealed, open, size }: { sealed: number; open: number; size: number }) {
  const shown = Math.min(sealed, open > 0 ? 11 : 12);
  const level = Math.max(0, Math.min(1, open / size));
  return (
    <span aria-hidden className="flex min-w-0 flex-wrap items-end gap-[3px]">
      {Array.from({ length: shown }, (_, n) => (
        <svg key={n} viewBox="0 0 24 40" className="h-9 w-[21px]">
          <path d={BOTTLE} className="fill-spirit stroke-spirit-2" strokeWidth={0.8} />
          <rect x="7.2" y="19" width="9.6" height="10" rx="1" className="fill-card/85" />
        </svg>
      ))}
      {open > 0 && (
        <svg viewBox="0 0 24 40" className="h-9 w-[21px]">
          <path d={BOTTLE} className="fill-sunk stroke-ink-4" strokeWidth={0.9} />
          <path d={BOTTLE} className="fill-spirit" style={{ clipPath: `inset(${(1 - level) * 88 + 8}% 0 0 0)` }} />
        </svg>
      )}
      {shown === 0 && open <= 0 && (
        <svg viewBox="0 0 24 40" className="h-9 w-[21px]">
          <path d={BOTTLE} className="fill-none stroke-ink-4" strokeWidth={0.9} strokeDasharray="2.5 2" />
        </svg>
      )}
      {sealed > shown && <span className="num pb-1 pl-1 text-xs text-ink-3">+{sealed - shown}</span>}
    </span>
  );
}
