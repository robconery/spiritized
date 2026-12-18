import { StageArt, type Art } from "./stage-art";

/** Dark, high-contrast pieces for the floor: big targets, readable with wet hands in a dim still house. */
export const darkField =
  "min-h-12 w-full rounded-xl border border-white/12 bg-black/30 px-3.5 text-base text-paper placeholder:text-paper/35 transition-[border-color,box-shadow] focus:border-copper-hi focus:shadow-[0_0_0_4px_rgba(224,122,69,0.18)] focus:outline-none";
export const darkBtn = "btn-primary min-h-12 px-6 text-base";

export function DarkField({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-paper/75">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-paper/50">{hint}</span>}
    </label>
  );
}

/** One floor task: a big row that opens its form. */
export function Task({ title, sub, children, open = false, id, art }: { title: string; sub: string; children: React.ReactNode; open?: boolean; id: string; art?: Art }) {
  return (
    <details id={id} open={open} className="group rounded-[18px] bg-white/[0.05] ring-1 ring-white/10 transition-colors hover:bg-white/[0.07] open:bg-white/[0.08] open:ring-spirit/25">
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-4 px-5 py-3 [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="grid size-10 shrink-0 place-items-end">{art && <StageArt art={art} size={40} ground="char" />}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold text-paper">{title}</span>
          <span className="block text-sm text-paper/55">{sub}</span>
        </span>
        <span aria-hidden className="grid size-9 place-items-center rounded-full bg-white/10 text-paper/80 transition-[transform,background-color,color] duration-300 ease-[var(--ease-spring)] group-hover:bg-white/15 group-open:rotate-45 group-open:bg-spirit group-open:text-char">
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </span>
      </summary>
      <div className="border-t border-white/10 px-5 pt-4 pb-5">{children}</div>
    </details>
  );
}
