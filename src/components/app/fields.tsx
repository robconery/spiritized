import { StageArt, type Art } from "./stage-art";

/** Labelled inputs used across the app. Server components; no state. */
export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[13px] font-medium text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-3">{hint}</span>}
    </label>
  );
}

/** An empty list. Pass `art` only for a true first-run empty, never for a filter that matched nothing. */
export function Empty({ title, children, art, action }: { title: string; children?: React.ReactNode; art?: Art; action?: React.ReactNode }) {
  return (
    <div className="rounded-[14px] border border-dashed border-line-2 px-6 py-10 text-center">
      {art && <StageArt art={art} size={112} className="mx-auto mb-4" />}
      <p className="font-serif text-lg font-semibold">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-sm text-ink-2">{children}</div>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function PageHead({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-serif text-[28px] leading-tight font-semibold tracking-[-0.018em] sm:text-[32px]">{title}</h1>
        {sub && <div className="mt-1.5 text-sm text-ink-2">{sub}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export const pg = (n: number, d = 2) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
export const day = (d: Date | string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "Pacific/Honolulu" });
export const dayYear = (d: Date | string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "Pacific/Honolulu" });
export const time = (d: Date) => d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Pacific/Honolulu" });
