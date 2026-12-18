import { redirect } from "next/navigation";
import { barrelStates } from "@/core/ledger/model";
import { starterQuestions } from "@/core/chat/model";
import { vesselStatuses } from "@/core/floor/model";
import { aiStatus } from "../../lib/ai";
import { requireMember } from "../../lib/company";
import { loadCompany } from "../../lib/load";
import { AskChat } from "./ask-chat";

export const metadata = { title: "Ask" };

/** Ask: chat with your distillery (D-026). Only there when the company has AI connected (D-035). */
export default async function AskPage() {
  const m = await requireMember();
  const ai = await aiStatus(m);
  if (!ai.ask) redirect("/app/connect");
  const i = await loadCompany(m);
  const f = m.facility;
  const events = f ? i.events.filter((e) => e.facilityId === f.id) : [];
  const vessels = f ? vesselStatuses(m.plant.vessels.filter((v) => v.facilityId === f.id), m.plant.batches, events, i.now) : [];
  const aging = f ? barrelStates(m.plant.barrels.filter((b) => b.facilityId === f.id), events, i.now).filter((b) => b.status === "aging") : [];
  const starters = starterQuestions({
    fermenting: vessels.flatMap((v) => (v.batch ? [{ vessel: v.name, day: v.batch.days }] : [])),
    barrelsAging: aging.length,
    oldestBarrel: [...aging].sort((a, b) => b.ageDays - a.ageDays)[0]?.number ?? null,
    draftsWaiting: i.drafts.filter((d) => d.status === "pending").length,
    firstVessel: vessels[0]?.name ?? null,
    canClose: m.can("close"),
  });
  const hour = Number(i.now.toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "Pacific/Honolulu" }));
  const greeting = hour < 5 ? "Late one" : hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening";
  const first = m.who.name.trim().split(/\s+/)[0];
  return <AskChat orgId={m.org.id} company={m.org.name} greeting={first && !/\d/.test(first) ? `${greeting}, ${first}.` : `${greeting}.`} ai={{ name: ai.provider ?? "AI", own: ai.source === "company" }} starters={starters} />;
}
