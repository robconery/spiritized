"use client";

import type { OutboxState } from "@/app/lib/device/outbox";
import { useOutbox } from "./use-outbox";

/** Hides a choice an entry on this phone has already used: a barrel just filled, a fermenter just mashed. */
export function Unless({ by, id, children }: { by: Exclude<keyof OutboxState["held"], "mashes">; id: string; children: React.ReactNode }) {
  return useOutbox().held[by].has(id) ? null : children;
}

/** Mashes logged on this phone that the page doesn't know yet, so the still can run on them. */
export function WaitingMashes() {
  return useOutbox().held.mashes.map((m) => (
    <option key={m.batchId} value={m.batchId}>
      {m.spirit} (mashed on this phone)
    </option>
  ));
}
