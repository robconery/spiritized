"use client";

import { usePathname } from "next/navigation";
import { useRef } from "react";

/** A select that submits its form as soon as it changes. Works without JavaScript through the Go button. */
export function Switcher({ action, name, value, options, label, hidden = [] }: { action: (f: FormData) => Promise<void>; name: string; value: string; options: { value: string; label: string }[]; label: string; hidden?: [string, string][] }) {
  const next = usePathname();
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form ref={ref} action={action} className="flex min-w-0 items-center">
      <input type="hidden" name="next" value={next} />
      {hidden.map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <label className="sr-only" htmlFor={`sw-${name}`}>
        {label}
      </label>
      <select
        id={`sw-${name}`}
        name={name}
        defaultValue={value}
        onChange={() => ref.current?.requestSubmit()}
        className="min-h-10 max-w-[10.5rem] min-w-0 cursor-pointer truncate rounded-full bg-card pr-8 pl-3.5 text-base font-medium text-ink shadow-lift transition-shadow hover:shadow-lift-hi focus:outline-none sm:max-w-[13rem] sm:text-sm"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <noscript>
        <button className="btn-ghost ml-1 min-h-10 px-2">Go</button>
      </noscript>
    </form>
  );
}
