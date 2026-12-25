"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { OrderLineInput } from "@/core/orders/commands";
import { wire } from "@/wiring";
import { requireMember } from "../../lib/company";
import { type FormState, act, numOf, optNum, optStr, str } from "../act";

const cents = (dollars: number | null) => (dollars === null ? null : Math.round(dollars * 100));

export async function saveOrderAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const lines: OrderLineInput[] = [];
  for (let n = 0; form.has(`l${n}_sku`); n++) {
    if (!str(form, `l${n}_sku`) && !str(form, `l${n}_units`)) continue;
    lines.push({ skuId: str(form, `l${n}_sku`), units: numOf(form, `l${n}_units`), unitCents: cents(optNum(form, `l${n}_price`)), lotId: optStr(form, `l${n}_lot`) });
  }
  let id = "";
  const res = await act(async () => {
    id = await wire().saveOrder.execute({ who: m.who, id: optStr(form, "id"), facilityId: str(form, "facilityId"), customerId: str(form, "customerId"), orderedOn: str(form, "orderedOn"), wantedOn: optStr(form, "wantedOn"), lines, notes: optStr(form, "notes") });
  }, "Saved.");
  if (!res?.ok) return res;
  revalidatePath("/app", "layout");
  redirect(`/app/orders/${id}`);
}

export async function cancelOrderAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().cancelOrder.execute({ who: m.who, id: str(form, "id") }), "Cancelled. Its bottles are free again.");
  revalidatePath("/app", "layout");
  return res;
}

export async function deliverOrderAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  let invoiceId = "";
  const res = await act(async () => {
    invoiceId = await wire().deliverOrder.execute({ who: m.who, id: str(form, "id"), deliveredOn: str(form, "deliveredOn") });
  }, "Delivered.");
  if (!res?.ok) return res;
  await wire().runAgents.execute({ orgId: m.org.id });
  revalidatePath("/app", "layout");
  redirect(`/app/invoices/${invoiceId}`);
}

export async function savePriceListAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const prices = Object.fromEntries(m.plant.skus.map((s) => [s.id, cents(optNum(form, `p:${s.id}`))]));
  const res = await act(() => wire().savePriceList.execute({ who: m.who, id: optStr(form, "id"), name: str(form, "name"), prices }), "Saved. New orders use these prices.");
  revalidatePath("/app/orders", "layout");
  return res;
}

export async function assignPriceListAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().assignPriceList.execute({ who: m.who, customerId: str(form, "customerId"), listId: optStr(form, "listId") }), "Saved.");
  revalidatePath("/app", "layout");
  return res;
}
