"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { bottleEvents, dumpEvents, fillEvents, gaugeEvent, happenedAt, lossEvent, readingEvent, removalEvent, stillRunEvents, toProcessingEvent, type Cut } from "@/core/floor/model";
import { InvalidEntry, barrelStates, holderContents } from "@/core/ledger/model";
import type { FacilityKind, VesselKind } from "@/core/plant/model";
import type { CustomerKind, InvoiceLine } from "@/core/sales/model";
import type { Role } from "@/core/tenancy/model";
import { AI_PROVIDERS, isProvider } from "@/core/ai/model";
import { wire } from "@/wiring";
import { COMPANY_COOKIE, FACILITY_COOKIE, requireMember } from "../lib/company";
import { requireUser } from "../lib/session";
import { type FormState, type KeyState, act, numOf, optNum, optStr, str } from "./act";

const YEAR = 60 * 60 * 24 * 365;

/** After any write, the agents look again so the inbox is current. */
async function afterWrite(orgId: string) {
  await wire().runAgents.execute({ orgId });
  revalidatePath("/app", "layout");
}

async function context() {
  const m = await requireMember();
  const app = wire();
  const events = await app.ledgerReader.forOrg(m.org.id);
  return { m, app, events, now: app.now() };
}

function facilityOf(m: Awaited<ReturnType<typeof requireMember>>, form: FormData) {
  const id = str(form, "facilityId") || m.facility?.id;
  if (!id || !m.plant.facilities.some((f) => f.id === id)) throw new InvalidEntry("Pick one of your facilities.");
  return id;
}

// ---------------- company and facility ----------------

export async function switchCompanyAction(form: FormData) {
  const user = await requireUser();
  const id = str(form, "orgId");
  const mine = await wire().myCompanies.forUser(user.id);
  if (mine.some((c) => c.org.id === id)) {
    const jar = await cookies();
    jar.set(COMPANY_COOKIE, id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: YEAR });
    jar.delete(FACILITY_COOKIE);
  }
  redirect("/app");
}

export async function switchFacilityAction(form: FormData) {
  const m = await requireMember();
  const id = str(form, "facilityId");
  if (m.plant.facilities.some((f) => f.id === id)) (await cookies()).set(FACILITY_COOKIE, id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: YEAR });
  redirect(str(form, "next") || "/app");
}

export async function createCompanyAction(_p: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  let id = "";
  let comped = false;
  const res = await act(async () => {
    const app = wire();
    // An invite from Rob can make the company free for good (D-039); his own companies always are (D-038).
    const invite = await app.openAdminInvite(user.email);
    comped = app.isAdminEmail(user.email) || Boolean(invite?.comped);
    id = await app.createCompany.execute({ userId: user.id, name: str(form, "name"), facilityName: str(form, "facility"), registry: optStr(form, "registry"), location: optStr(form, "location"), comped });
    if (invite) await app.acceptAdminInvite.execute({ inviteId: invite.id, orgId: id });
  }, "Created.");
  if (!res?.ok) return res;
  (await cookies()).set(COMPANY_COOKIE, id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: YEAR });
  // A new distillery picks its size and starts its trial first (D-038); free ones skip it.
  redirect(comped ? "/app/setup?welcome=1" : "/subscribe?welcome=1");
}

export async function exploreSampleAction() {
  const user = await requireUser();
  const app = wire();
  const mine = await app.myCompanies.forUser(user.id);
  let id = mine.find((c) => c.org.sample)?.org.id;
  if (!id) {
    id = await app.seedSample.execute({ userId: user.id, userName: user.name ?? "" });
    await app.runAgents.execute({ orgId: id });
  }
  (await cookies()).set(COMPANY_COOKIE, id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: YEAR });
  redirect("/app");
}

export async function updateCompanyAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().updateCompany.execute({ who: m.who, name: str(form, "name"), address: optStr(form, "address") }), "Saved.");
  revalidatePath("/app", "layout");
  return res;
}

export async function addFacilityAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(
    () => wire().addFacility.execute({ who: m.who, name: str(form, "name"), kind: (str(form, "kind") || "dsp") as FacilityKind, registry: optStr(form, "registry"), location: optStr(form, "location") }),
    "Facility added.",
  );
  revalidatePath("/app", "layout");
  return res;
}

export async function addVesselAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(
    () => wire().addVessel.execute({ who: m.who, facilityId: facilityOf(m, form), name: str(form, "name"), kind: str(form, "kind") as VesselKind, capacityGal: optNum(form, "capacity") }),
    "Vessel added.",
  );
  revalidatePath("/app", "layout");
  return res;
}

export async function addBarrelsAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const count = numOf(form, "count");
  const res = await act(
    () =>
      wire().addBarrels.execute({
        who: m.who,
        facilityId: facilityOf(m, form),
        prefix: str(form, "prefix"),
        start: numOf(form, "start"),
        count,
        sizeGal: numOf(form, "size") || 53,
        cooperage: optStr(form, "cooperage"),
        charLevel: optStr(form, "char"),
        rack: optStr(form, "rack"),
      }),
    `${count} barrel${count === 1 ? "" : "s"} added.`,
  );
  revalidatePath("/app", "layout");
  return res;
}

export async function addSkuAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(
    () => wire().addSku.execute({ who: m.who, code: str(form, "code"), name: str(form, "name"), sizeMl: numOf(form, "size"), proof: numOf(form, "proof"), priceCents: Math.round(numOf(form, "price") * 100) }),
    "Product added.",
  );
  revalidatePath("/app", "layout");
  return res;
}

export async function moveBarrelAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().moveBarrel.execute({ who: m.who, barrelId: str(form, "barrelId"), rack: str(form, "rack") }), "Moved.");
  revalidatePath("/app", "layout");
  return res;
}

// ---------------- the floor ----------------

export async function startMashAction(_p: FormState, form: FormData): Promise<FormState> {
  const { m, app, now } = await context();
  const res = await act(
    () =>
      app.startMash.execute({
        who: m.who,
        facilityId: facilityOf(m, form),
        vesselId: str(form, "vesselId"),
        spirit: str(form, "spirit"),
        recipe: optStr(form, "recipe"),
        gallons: numOf(form, "gallons"),
        gravity: optNum(form, "gravity"),
        at: happenedAt(optStr(form, "at"), now),
      }),
    "Mash started.",
  );
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

export async function readingAction(_p: FormState, form: FormData): Promise<FormState> {
  const { m, app, now } = await context();
  const res = await act(async () => {
    const vesselId = str(form, "vesselId");
    const batch = m.plant.batches.find((b) => b.vesselId === vesselId);
    await app.recordEntry.execute({
      who: m.who,
      events: [
        readingEvent({ id: app.ids(), facilityId: facilityOf(m, form), at: happenedAt(optStr(form, "at"), now), vesselId, batchId: str(form, "batchId") || batch?.id || null, gravity: optNum(form, "gravity"), tempF: optNum(form, "temp"), abv: optNum(form, "abv"), ph: optNum(form, "ph"), note: optStr(form, "note") }),
      ],
    });
  }, "Reading logged.");
  if (res?.ok) revalidatePath("/app", "layout");
  return res;
}

export async function stillRunAction(_p: FormState, form: FormData): Promise<FormState> {
  const { m, app, now } = await context();
  const res = await act(async () => {
    const cuts: Cut[] = (["heads", "hearts", "tails"] as const).map((cut) => ({ cut, wineGallons: numOf(form, `${cut}_wg`) || 0, proof: numOf(form, `${cut}_proof`) || 0, receiverId: str(form, `${cut}_to`) }));
    const batchId = optStr(form, "batchId");
    const batch = m.plant.batches.find((b) => b.id === batchId);
    await app.recordEntry.execute({
      who: m.who,
      events: stillRunEvents({ ids: app.ids, facilityId: facilityOf(m, form), at: happenedAt(optStr(form, "at"), now), batchId, stillId: optStr(form, "stillId"), spirit: batch?.spirit ?? (str(form, "spirit") || "Spirit"), cuts }),
    });
  }, "Still run recorded.");
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

export async function fillAction(_p: FormState, form: FormData): Promise<FormState> {
  const { m, app, events, now } = await context();
  const res = await act(async () => {
    const chosen = new Set(form.getAll("barrelId").map(String));
    const states = barrelStates(m.plant.barrels, events, now).filter((b) => chosen.has(b.id));
    await app.recordEntry.execute({
      who: m.who,
      events: fillEvents({ ids: app.ids, facilityId: facilityOf(m, form), at: happenedAt(optStr(form, "at"), now), barrels: states, fromVesselId: str(form, "fromVesselId"), wineGallonsEach: numOf(form, "wg"), proof: numOf(form, "proof"), spirit: str(form, "spirit") }),
    });
    return `Filled ${states.length} barrel${states.length === 1 ? "" : "s"}.`;
  }, "Filled.");
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

export async function regaugeAction(_p: FormState, form: FormData): Promise<FormState> {
  const { m, app, events, now } = await context();
  const res = await act(async () => {
    const b = barrelStates(m.plant.barrels, events, now).find((x) => x.id === str(form, "barrelId"));
    if (!b) throw new InvalidEntry("Pick a barrel.");
    await app.recordEntry.execute({ who: m.who, events: [gaugeEvent({ id: app.ids(), facilityId: b.facilityId, at: happenedAt(optStr(form, "at"), now), barrel: b, wineGallons: numOf(form, "wg"), proof: numOf(form, "proof") })] });
  }, "Regauge logged. The Warehouse agent drafted the difference for the back office.");
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

export async function dumpAction(_p: FormState, form: FormData): Promise<FormState> {
  const { m, app, events, now } = await context();
  const res = await act(async () => {
    const b = barrelStates(m.plant.barrels, events, now).find((x) => x.id === str(form, "barrelId"));
    if (!b) throw new InvalidEntry("Pick a barrel.");
    const wg = optNum(form, "wg");
    const proof = optNum(form, "proof");
    await app.recordEntry.execute({
      who: m.who,
      events: dumpEvents({ ids: app.ids, facilityId: b.facilityId, at: happenedAt(optStr(form, "at"), now), barrel: b, intoVesselId: str(form, "intoVesselId"), gauge: wg && proof ? { wineGallons: wg, proof } : null }),
    });
  }, "Barrel dumped.");
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

export async function toProcessingAction(_p: FormState, form: FormData): Promise<FormState> {
  const { m, app, now } = await context();
  const res = await act(
    () =>
      app.recordEntry.execute({
        who: m.who,
        events: [toProcessingEvent({ id: app.ids(), facilityId: facilityOf(m, form), at: happenedAt(optStr(form, "at"), now), fromVesselId: str(form, "fromVesselId"), intoVesselId: str(form, "intoVesselId"), wineGallons: numOf(form, "wg"), proof: numOf(form, "proof") })],
      }),
    "Moved to processing.",
  );
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

export async function bottleAction(_p: FormState, form: FormData): Promise<FormState> {
  const { m, app, events, now } = await context();
  const res = await act(async () => {
    const sku = m.plant.skus.find((s) => s.id === str(form, "skuId"));
    if (!sku) throw new InvalidEntry("Pick a product.");
    const tankId = str(form, "fromVesselId");
    await app.recordEntry.execute({
      who: m.who,
      events: bottleEvents({ ids: app.ids, facilityId: facilityOf(m, form), at: happenedAt(optStr(form, "at"), now), fromVesselId: tankId, sku, units: numOf(form, "units"), tank: holderContents(events).get(tankId), lossProofGallons: optNum(form, "loss") }),
    });
  }, "Bottling run recorded.");
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

export async function removeTaxpaidAction(_p: FormState, form: FormData): Promise<FormState> {
  const { m, app, now } = await context();
  const res = await act(async () => {
    const sku = m.plant.skus.find((s) => s.id === str(form, "skuId"));
    if (!sku) throw new InvalidEntry("Pick a product.");
    await app.recordEntry.execute({
      who: m.who,
      events: [removalEvent({ id: app.ids(), facilityId: facilityOf(m, form), at: happenedAt(optStr(form, "at"), now), sku, units: numOf(form, "units"), channel: str(form, "channel") || "tasting room", note: optStr(form, "note") })],
    });
  }, "Removal recorded.");
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

export async function lossAction(_p: FormState, form: FormData): Promise<FormState> {
  const { m, app, now } = await context();
  const res = await act(
    () =>
      app.recordEntry.execute({
        who: m.who,
        events: [lossEvent({ id: app.ids(), facilityId: facilityOf(m, form), at: happenedAt(optStr(form, "at"), now), account: (str(form, "account") || "production") as "production", holderId: optStr(form, "holderId"), proofGallons: numOf(form, "pg"), note: str(form, "note") })],
      }),
    "Loss recorded.",
  );
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

export async function reverseAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().reverseEntry.execute({ who: m.who, eventId: str(form, "eventId") }), "Undone. The reversal is in the ledger and the original stays visible.");
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

// ---------------- agents ----------------

export async function runAgentsAction() {
  const m = await requireMember();
  await afterWrite(m.org.id);
}

export async function approveDraftAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().approveDraft.execute({ who: m.who, draftId: str(form, "draftId") }), "Approved.");
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

export async function rejectDraftAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().rejectDraft.execute({ who: m.who, draftId: str(form, "draftId"), reason: optStr(form, "reason") }), "Sent back.");
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

export async function editDraftAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const values: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (k.startsWith("f_")) values[k.slice(2)] = String(v);
  const res = await act(() => wire().editDraft.execute({ who: m.who, draftId: str(form, "draftId"), values }), "Edited by you.");
  revalidatePath("/app", "layout");
  return res;
}

export async function importPosAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const file = form.get("file");
  const csv = file && typeof file === "object" && "text" in file && (file as File).size ? await (file as File).text() : str(form, "csv");
  const res = await act(() => wire().importPosSales.execute({ who: m.who, facilityId: facilityOf(m, form), csv }), "Imported.");
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

export async function addBillAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(
    () => wire().addSupplierBill.execute({ who: m.who, facilityId: facilityOf(m, form), supplier: str(form, "supplier"), reference: optStr(form, "reference"), billedOn: str(form, "billedOn"), lines: str(form, "lines") }),
    "Invoice added. Capture drafted a receipt in the inbox.",
  );
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

// ---------------- close ----------------

export async function closeMonthAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().closeMonth.execute({ who: m.who, facilityId: facilityOf(m, form), month: str(form, "month") }), "Closed. The filing packet is ready.");
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

export async function markFiledAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().markFiled.execute({ who: m.who, facilityId: facilityOf(m, form), month: str(form, "month"), confirmation: str(form, "confirmation") }), "Marked filed.");
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

// ---------------- team ----------------

export async function inviteAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().inviteMember.execute({ who: m.who, email: str(form, "email"), role: str(form, "role") as Role }), "Invited. They join the first time they sign in with that email.");
  revalidatePath("/app/team");
  return res;
}

export async function removeMemberAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().removeMember.execute({ who: m.who, userId: str(form, "userId"), ownerId: m.org.ownerId }), "Removed.");
  revalidatePath("/app/team");
  return res;
}

// ---------------- sales ----------------

function customerInput(form: FormData) {
  return { name: str(form, "name"), kind: (str(form, "kind") || "retailer") as CustomerKind, email: optStr(form, "email"), phone: optStr(form, "phone"), address: optStr(form, "address"), terms: numOf(form, "terms") || 0 };
}

export async function addCustomerAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().addCustomer.execute({ who: m.who, ...customerInput(form) }), "Customer added.");
  revalidatePath("/app/invoices", "layout");
  return res;
}

export async function changeCustomerAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().changeCustomer.execute({ who: m.who, id: str(form, "id"), ...customerInput(form) }), "Saved.");
  revalidatePath("/app/invoices", "layout");
  return res;
}

export async function saveInvoiceAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const lines: InvoiceLine[] = [];
  for (let n = 0; n < 30; n++) {
    if (!form.has(`l${n}_desc`)) continue;
    const desc = str(form, `l${n}_desc`);
    const qty = numOf(form, `l${n}_qty`);
    if (!desc && !qty) continue;
    lines.push({ skuId: optStr(form, `l${n}_sku`), description: desc, qty: qty || 0, unitCents: Math.round((numOf(form, `l${n}_price`) || 0) * 100) });
  }
  let id = "";
  const res = await act(async () => {
    id = await wire().saveInvoice.execute({ who: m.who, id: optStr(form, "id"), facilityId: facilityOf(m, form), customerId: str(form, "customerId"), issuedOn: str(form, "issuedOn"), lines, notes: optStr(form, "notes"), removeTaxpaid: form.get("removeTaxpaid") === "on" });
  }, "Saved.");
  if (!res?.ok) return res;
  revalidatePath("/app/invoices", "layout");
  redirect(`/app/invoices/${id}`);
}

export async function issueInvoiceAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().issueInvoice.execute({ who: m.who, id: str(form, "id") }), "Issued.");
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

export async function paidInvoiceAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().markInvoicePaid.execute({ who: m.who, id: str(form, "id"), paidOn: str(form, "paidOn") }), "Marked paid.");
  revalidatePath("/app/invoices", "layout");
  return res;
}

export async function voidInvoiceAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().voidInvoice.execute({ who: m.who, id: str(form, "id") }), "Voided. Its taxpaid removal was reversed.");
  if (res?.ok) await afterWrite(m.org.id);
  return res;
}

// ---------------- API keys for the MCP server ----------------

export async function createKeyAction(_p: KeyState, form: FormData): Promise<KeyState> {
  const m = await requireMember();
  let key = "";
  const res = await act(async () => {
    key = await wire().createApiKey.execute({ who: m.who, name: str(form, "name") });
  }, "Key made. Copy it now: it won't be shown again.");
  revalidatePath("/app/connect");
  return res?.ok ? { ...res, key } : res;
}

export async function revokeKeyAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().revokeApiKey.execute({ who: m.who, id: str(form, "id") }), "Revoked. Anything using it stops working now.");
  revalidatePath("/app/connect");
  return res;
}

export async function disconnectAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const res = await act(() => wire().disconnect.execute({ who: m.who, grantId: str(form, "grantId") }), "Disconnected. It can't reach your distillery any more.");
  revalidatePath("/app/connect");
  return res;
}

/** Connects the company's own Claude or ChatGPT account for Ask (D-028). */
export async function connectAiAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const provider = str(form, "provider");
  if (!isProvider(provider)) return { ok: false, message: "Pick Claude or ChatGPT." };
  const res = await act(() => wire().connectAi.execute({ who: m.who, provider, key: str(form, "key") }), `${AI_PROVIDERS[provider].name} is connected. Ask is in your menu now.`);
  revalidatePath("/app", "layout");
  return res;
}

export async function disconnectAiAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const provider = str(form, "provider");
  if (!isProvider(provider)) return { ok: false, message: "Pick Claude or ChatGPT." };
  const res = await act(() => wire().disconnectAi.execute({ who: m.who, provider }), `${AI_PROVIDERS[provider].name} is disconnected and its key deleted.`);
  revalidatePath("/app", "layout");
  return res;
}

export async function chooseAiAction(_p: FormState, form: FormData): Promise<FormState> {
  const m = await requireMember();
  const provider = str(form, "provider");
  if (!isProvider(provider)) return { ok: false, message: "Pick Claude or ChatGPT." };
  const res = await act(() => wire().chooseAi.execute({ who: m.who, provider }), `Ask uses ${AI_PROVIDERS[provider].name} now.`);
  revalidatePath("/app", "layout");
  return res;
}

/** The first-run walkthrough is done or skipped: don't open it by itself again (D-035). */
export async function finishTourAction(): Promise<void> {
  const user = await requireUser();
  await wire().finishTour.execute({ userId: user.id });
}
