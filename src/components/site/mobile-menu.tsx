"use client";

import { useRef } from "react";
import { Menu } from "./icons";

/** The phone menu: a native disclosure that closes itself when a link inside is followed. */
export function MobileMenu({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  return (
    <details ref={ref} className="group md:hidden">
      <summary className="btn-ghost size-11 cursor-pointer list-none px-0 [&::-webkit-details-marker]:hidden" aria-label="Menu">
        <Menu size={20} />
      </summary>
      <div
        className="absolute inset-x-0 top-full border-b border-line bg-paper px-5 pt-2 pb-5 shadow-lift-hi"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) ref.current?.removeAttribute("open");
        }}
      >
        {children}
      </div>
    </details>
  );
}
