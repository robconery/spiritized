"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Provider } from "@/core/connections/model";
import { happenedAt } from "@/core/floor/model";
import { InvalidEntry } from "@/core/ledger/model";
import { KEYS } from "@/core/quickbooks/model/accounts";
import type { EntryKind } from "@/core/quickbooks/model/entries";
import { type SaleMode, type Target, readTarget } from "@/core/square/model/mapping";
import { wire } from "@/wiring";
import { requireMember } from "../../lib/company";
import { type FormState, act, numOf, optStr, str } from "../act";

const refresh = () => revalidatePath("/app", "layout");

function providerOf(form: FormData): Provider {
  const p = str(form, "provider");
  if (p !== "square" && p !== "quickbooks") throw new InvalidEntry("Pick Square or QuickBooks.");
  return p;
}

/** Sends an owner to Square or Intuit to allow access. */
export async function connectAccountAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  let url = "";
  const res = await act(async () => {
    url = await wire().startConnect.execute({ who: m.who, provider: providerOf(form) });
  }, "Opening the sign-in…");
  if (res?.ok) redirect(url);
  return res;
}

export async function disconnectAccountAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().disconnectAccount.execute({ who: m.who, provider: providerOf(form) }), "Disconnected.");
  if (res?.ok) refresh();
  return res;
}

// ---------------- Square ----------------

export async function readSquareAction(): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().readSquareCatalog.execute({ orgId: m.org.id, by: m.who }), "Items and locations are up to date.");
  refresh();
  return res;
}

export async function confirmSquareAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const locations: Record<string, string | null> = {};
  const targets: Record<string, Target | null> = {};
  for (const [k, v] of form.entries()) {
    if (k.startsWith("loc_")) locations[k.slice(4)] = String(v) || null;
    if (k.startsWith("t_")) targets[k.slice(2)] = readTarget(String(v), str(form, `ml_${k.slice(2)}`));
  }
  const res = await act(async () => {
    const app = wire();
    await app.confirmSquare.execute({ who: m.who, mode: str(form, "mode") as SaleMode, startsOn: str(form, "startsOn"), locations, targets });
    try {
      await app.pullSales.execute({ orgId: m.org.id, by: null });
    } catch (err) {
      app.log.warn("first pull after setup failed", { reason: err instanceof Error ? err.message : "unknown" });
      return "Saved. Square didn't answer just now, so sales will be counted at the next check.";
    }
  }, "Saved. Sales are being counted.");
  if (res?.ok) refresh();
  return res;
}

export async function checkSquareAction(): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().pullSales.execute({ orgId: m.org.id, by: m.who }), "Up to date with Square.");
  refresh();
  return res;
}

export async function moveToShelfAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const app = wire();
  const res = await act(
    () => app.moveToShelf.execute({ who: m.who, id: str(form, "id"), fromFacilityId: str(form, "from"), toFacilityId: str(form, "to"), skuId: str(form, "skuId"), units: numOf(form, "units"), at: happenedAt(optStr(form, "at"), app.now()), note: optStr(form, "note") }),
    "Moved. The taxpaid removal is on the ledger and the bottles are on the shelf.",
  );
  if (res?.ok) {
    await app.runAgents.execute({ orgId: m.org.id });
    refresh();
  }
  return res;
}

export async function countShelfAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().countShelf.execute({ who: m.who, facilityId: str(form, "facilityId"), skuId: str(form, "skuId"), bottles: numOf(form, "bottles"), openMl: numOf(form, "openMl") || 0, note: optStr(form, "note") }), "Count saved.");
  if (res?.ok) refresh();
  return res;
}

// ---------------- QuickBooks ----------------

export async function readChartAction(): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().readChart.execute({ orgId: m.org.id, by: m.who }), "Accounts are up to date.");
  refresh();
  return res;
}

export async function confirmMappingAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const accounts = Object.fromEntries(KEYS.map((k) => [k, str(form, k)]));
  const res = await act(() => wire().confirmMapping.execute({ who: m.who, accounts, startsOn: str(form, "startsOn") }), "Confirmed. Entries start going across now.");
  if (res?.ok) refresh();
  return res;
}

export async function syncBooksAction(): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().syncBooks.execute({ orgId: m.org.id, by: m.who }), "Sync finished.");
  refresh();
  return res;
}

export async function retryEntryAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(async () => {
    const app = wire();
    await app.retryEntry.execute({ who: m.who, kind: str(form, "kind") as EntryKind, localId: str(form, "localId") });
    await app.syncBooks.execute({ orgId: m.org.id, by: m.who });
  }, "Tried again. The line shows how it went.");
  refresh();
  return res;
}
