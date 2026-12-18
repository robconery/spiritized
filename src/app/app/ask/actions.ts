"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/app/lib/company";
import { contextForMember } from "@/app/lib/mcp/context";
import { callTool } from "@/app/lib/mcp/server";
import { TOOLS } from "@/app/lib/mcp/tools";
import { act } from "../act";

export type CardResult = { ok: boolean; message: string; entryIds?: string[] };

/**
 * Posts what a card proposed, as the person tapping it (D-026). Only tools that change
 * something come through here; roles and closed months refuse exactly as in the app.
 * Returns the ledger entries it made, so the card can offer Undo.
 */
export async function postCardAction(tool: string, args: Record<string, unknown>): Promise<CardResult> {
  const m = await requireMember();
  const t = TOOLS.find((x) => x.name === tool);
  if (!t || t.readOnly) return { ok: false, message: "That card can't be posted." };
  const c = await contextForMember(m);
  const before = new Set((await c.app.ledgerReader.forOrg(m.org.id)).map((e) => e.id));
  const r = await callTool(c, tool, args);
  if ("error" in r) return { ok: false, message: r.error };
  const made = (await c.app.ledgerReader.forOrg(m.org.id)).filter((e) => !before.has(e.id) && e.recordedBy === m.who.name).map((e) => e.id);
  revalidatePath("/app", "layout");
  const out = r.out as { message?: string } | null;
  return { ok: true, message: out?.message ?? "Posted.", entryIds: made };
}

/** Undoes what a card just posted: reverses each entry it made. */
export async function undoCardAction(entryIds: string[]): Promise<CardResult> {
  const m = await requireMember();
  const app = (await contextForMember(m)).app;
  const res = await act(async () => {
    for (const id of entryIds.slice(0, 20)) await app.reverseEntry.execute({ who: m.who, eventId: id });
  }, "Undone. The entries stay in the ledger with their reversals.");
  revalidatePath("/app", "layout");
  return { ok: Boolean(res?.ok), message: res?.message ?? "Undone." };
}
