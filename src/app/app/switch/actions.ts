"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { InvalidEntry } from "@/core/ledger/model";
import { FILE_KINDS, type FileKind, KIND_FIELDS, TRANSACTION_TYPES, type TransactionType } from "@/core/migration/model";
import { wire } from "@/wiring";
import { requireMember } from "../../lib/company";
import { type FormState, act, str } from "../act";

/** What the form fields starting with `prefix` hold, without the prefix. */
function group(form: FormData, prefix: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (k.startsWith(prefix) && typeof v === "string") out[k.slice(prefix.length)] = v;
  return out;
}

async function context() {
  const m = await requireMember();
  if (!m.facility) throw new Error("No facility");
  return { m, app: wire(), at: { who: m.who, facilityId: m.facility.id } };
}

/** Runs a step of the move and shows the page again when it went through. */
async function step(run: () => Promise<unknown>, done: string): Promise<FormState> {
  const res = await act(run, done);
  if (res?.ok) revalidatePath("/app", "layout");
  return res;
}

export async function startMigrationAction(_p: FormState, form: FormData): Promise<FormState> {
  const { app, at } = await context();
  return step(() => app.startMigration.execute({ ...at, oldSystem: str(form, "oldSystem"), filedMonth: str(form, "filedMonth") }), "Saved.");
}

export async function uploadImportAction(_p: FormState, form: FormData): Promise<FormState> {
  const { app, at } = await context();
  const picked = form.get("file");
  const file = picked && typeof picked === "object" && "arrayBuffer" in picked && picked.size ? picked : null;
  let id = "";
  const res = await step(async () => {
    const bytes = file ? await file.arrayBuffer() : (new TextEncoder().encode(str(form, "text")).buffer as ArrayBuffer);
    id = await app.uploadImport.execute({ ...at, purpose: str(form, "purpose") === "replay" ? "replay" : "opening", name: file?.name || "Pasted rows", bytes });
  }, "Read.");
  if (res?.ok) redirect(`/app/switch/file/${id}`);
  return res;
}

export async function mapImportAction(_p: FormState, form: FormData): Promise<FormState> {
  const { m, app } = await context();
  const kind = str(form, "kind");
  const types = Object.fromEntries(Object.entries(group(form, "type:")).filter((e): e is [string, TransactionType] => e[1] in TRANSACTION_TYPES));
  return step(async () => {
    if (!(kind in FILE_KINDS)) throw new InvalidEntry("Say what the file holds.");
    await app.mapImport.execute({ who: m.who, id: str(form, "id"), kind: kind as FileKind, columns: group(form, "col:"), types });
  }, "Saved. The rows below are read again.");
}

export async function fixImportRowAction(_p: FormState, form: FormData): Promise<FormState> {
  const { m, app } = await context();
  const fields = new Set<string>(Object.values(KIND_FIELDS).flatMap((k) => k.fields));
  const values = Object.fromEntries(Object.entries(group(form, "v:")).filter(([k]) => fields.has(k)));
  return step(() => app.fixImportRow.execute({ who: m.who, id: str(form, "id"), row: Number(str(form, "row")), skip: str(form, "do") === "skip", values }), "Saved.");
}

export async function postImportAction(_p: FormState, form: FormData): Promise<FormState> {
  const { m, app } = await context();
  const res = await step(() => app.postImport.execute({ who: m.who, id: str(form, "id") }), "In the ledger.");
  if (res?.ok) {
    await app.runAgents.execute({ orgId: m.org.id });
    redirect("/app/switch#opening");
  }
  return res;
}

export async function undoImportAction(_p: FormState, form: FormData): Promise<FormState> {
  const { m, app } = await context();
  let id = "";
  const res = await step(async () => {
    id = await app.undoImport.execute({ who: m.who, id: str(form, "id") });
  }, "Taken back out.");
  if (res?.ok) {
    await app.runAgents.execute({ orgId: m.org.id });
    redirect(`/app/switch/file/${id}`);
  }
  return res;
}

export async function removeImportAction(_p: FormState, form: FormData): Promise<FormState> {
  const { m, app } = await context();
  const res = await step(() => app.removeImport.execute({ who: m.who, id: str(form, "id") }), "Removed.");
  if (res?.ok) redirect("/app/switch");
  return res;
}

export async function saveFiledAction(_p: FormState, form: FormData): Promise<FormState> {
  const { app, at } = await context();
  return step(() => app.saveFiled.execute({ ...at, filed: group(form, "filed:") }), "Saved and compared.");
}

export async function saveCauseAction(_p: FormState, form: FormData): Promise<FormState> {
  const { app, at } = await context();
  return step(() => app.saveFiled.execute({ ...at, causes: group(form, "cause:") }), "Cause saved.");
}

export async function oldReadOnlyAction(_p: FormState, form: FormData): Promise<FormState> {
  const { app, at } = await context();
  return step(() => app.markOldReadOnly.execute({ ...at, readOnly: str(form, "readOnly") === "yes" }), "Saved.");
}

export async function finishSwitchAction(): Promise<FormState> {
  const { app, at } = await context();
  return step(() => app.finishSwitch.execute(at), "Done. Proofline is your system of record from here.");
}
