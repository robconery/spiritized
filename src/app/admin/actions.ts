"use server";

import { revalidatePath } from "next/cache";
import { InvalidAdminRequest, NotAdmin } from "@/core/admin/model";
import { BillingOff } from "@/core/billing/model";
import { wire } from "@/wiring";
import type { FormState } from "../app/act";
import { str } from "../app/act";
import { requireAdmin } from "../lib/admin";

/** Runs an admin command and turns a refusal into a message. */
async function adminAct(run: (by: { email: string }) => Promise<unknown>, done: string): Promise<FormState> {
  const user = await requireAdmin();
  try {
    await run({ email: user.email });
  } catch (err) {
    if (err instanceof InvalidAdminRequest || err instanceof NotAdmin || err instanceof BillingOff) return { ok: false, message: err.message, at: Date.now() };
    throw err;
  }
  revalidatePath("/admin");
  return { ok: true, message: done, at: Date.now() };
}

export async function inviteAction(_p: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email");
  const offer = str(form, "offer");
  return adminAct(
    (by) => wire().inviteDistillery.execute({ by, email, comped: offer === "free", trialDays: offer === "free" ? 7 : Number(offer), note: str(form, "note") || null }),
    `Invite sent to ${email.trim().toLowerCase()}.`,
  );
}

export async function compAction(_p: FormState, form: FormData): Promise<FormState> {
  const comped = str(form, "comped") === "1";
  return adminAct((by) => wire().setComped.execute({ by, orgId: str(form, "orgId"), comped }), comped ? "Now free." : "Back on paying.");
}

export async function extendAction(_p: FormState, form: FormData): Promise<FormState> {
  const days = Number(str(form, "days"));
  return adminAct((by) => wire().extendTrial.execute({ by, orgId: str(form, "orgId"), days }), `Added ${days} days.`);
}

export async function sizeAction(_p: FormState, form: FormData): Promise<FormState> {
  return adminAct((by) => wire().changeSize.execute({ by, orgId: str(form, "orgId"), planId: str(form, "planId") }), "Size changed. The new price starts with the next bill.");
}
