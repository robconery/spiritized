"use client";

import { useState } from "react";

/** The server address in a box with a copy button. */
export function CopyUrl({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-stretch gap-2">
      <code className="num flex min-h-11 min-w-0 flex-1 items-center overflow-x-auto rounded-lg bg-sunk px-3 text-sm whitespace-nowrap">{url}</code>
      <button
        type="button"
        onClick={() => void navigator.clipboard.writeText(url).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        })}
        className="btn-primary shrink-0"
      >
        {done ? "Copied" : "Copy address"}
      </button>
    </div>
  );
}
