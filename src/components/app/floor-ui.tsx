/** Dark, high-contrast pieces for the floor: big targets, readable with wet hands in a dim still house. */
export const darkField =
  "min-h-12 w-full rounded-lg border border-white/15 bg-black/25 px-3 text-base text-paper placeholder:text-paper/35 focus:border-[#e0895a] focus:outline-none";
export const darkBtn = "btn min-h-12 bg-accent px-5 text-base text-white hover:bg-[#bd5627]";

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
export function Task({ title, sub, children, open = false, id }: { title: string; sub: string; children: React.ReactNode; open?: boolean; id: string }) {
  return (
    <details id={id} open={open} className="group rounded-[14px] bg-white/[0.06] ring-1 ring-white/10 open:bg-white/[0.08]">
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-4 px-5 py-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold text-paper">{title}</span>
          <span className="block text-sm text-paper/55">{sub}</span>
        </span>
        <span aria-hidden className="grid size-8 place-items-center rounded-full bg-white/10 text-paper/80 transition-transform group-open:rotate-45">
          +
        </span>
      </summary>
      <div className="border-t border-white/10 px-5 pt-4 pb-5">{children}</div>
    </details>
  );
}
