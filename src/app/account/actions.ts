"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { InvalidName } from "@/core/account/model";
import { BillingOff } from "@/core/billing/model";
import { wire } from "@/wiring";
import { requireMember } from "../lib/company";
import { origin, requireUser } from "../lib/session";

export type FormState = { ok: boolean; message: string } | null;

export async function renameAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  try {
    await wire().renameUser.execute({ userId: user.id, name: String(form.get("name") ?? "") });
  } catch (err) {
    if (err instanceof InvalidName) return { ok: false, message: err.message };
    throw err;
  }
  revalidatePath("/account");
  return { ok: true, message: "Saved." };
}

/** Sends an owner to Stripe's customer portal for their company. */
export async function portalAction() {
  const m = await requireMember();
  let url: string;
  try {
    url = await wire().openBillingPortal.execute({ who: m.who, origin: await origin() });
  } catch (err) {
    console.error("[billing] portal failed", err);
    redirect(`/account?billing=${err instanceof BillingOff ? "off" : "failed"}`);
  }
  redirect(url);
}

export async function deleteAccountAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  if (String(form.get("confirm") ?? "").trim().toLowerCase() !== "delete") {
    return { ok: false, message: 'Type "delete" to confirm.' };
  }
  try {
    await wire().deleteAccount.execute({ userId: user.id });
  } catch (err) {
    console.error("[account] delete failed", err);
    return { ok: false, message: "We couldn't cancel your subscription, so nothing was deleted. Try again or contact support." };
  }
  redirect("/?deleted=1");
}
