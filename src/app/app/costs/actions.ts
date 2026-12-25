"use server";

import { revalidatePath } from "next/cache";
import { wire } from "@/wiring";
import { requireMember } from "../../lib/company";
import { type FormState, act, str } from "../act";

export async function setCostRatesAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const prices: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (k.startsWith("c:") && typeof v === "string") prices[k.slice(2)] = v;
  const res = await act(() => wire().setCostRates.execute({ who: m.who, from: str(form, "from"), prices }), "Saved. The costs on this page are worked out again.");
  revalidatePath("/app", "layout");
  return res;
}
