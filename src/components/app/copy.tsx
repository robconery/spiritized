"use client";

import { useState } from "react";

/** A value with a copy button, for typing a filing into Pay.gov one field at a time. */
export function CopyValue({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1400);
        });
      }}
      className="group inline-flex min-h-11 items-center gap-2 rounded-lg px-2.5 text-right hover:bg-sunk focus-visible:bg-sunk"
      aria-label={`Copy ${label}: ${value}`}
    >
      <span className="num font-semibold">{value}</span>
      <span className={`text-xs font-medium ${done ? "text-good" : "text-ink-3 group-hover:text-accent"}`}>{done ? "Copied" : "Copy"}</span>
    </button>
  );
}

/** Opens the browser's print dialog. */
export function PrintButton({ children = "Print", className = "btn-primary" }: { children?: React.ReactNode; className?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={`${className} print:hidden`}>
      {children}
    </button>
  );
}
