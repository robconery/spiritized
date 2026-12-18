import { barrelStates } from "@/core/ledger/model";
import { AI_PROVIDERS } from "@/core/ai/model";
import { starterQuestions } from "@/core/chat/model";
import { vesselStatuses } from "@/core/floor/model";
import { wire } from "@/wiring";
import { requireMember } from "../../lib/company";
import { loadCompany } from "../../lib/load";
import { AskChat } from "./ask-chat";

export const metadata = { title: "Ask" };

/** Ask: chat with your distillery (D-026). */
export default async function AskPage() {
  const m = await requireMember();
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
  const ai = await wire().chatFor(m.org.id);
  const first = m.who.name.trim().split(/\s+/)[0];
  return <AskChat orgId={m.org.id} company={m.org.name} greeting={first && !/\d/.test(first) ? `${greeting}, ${first}.` : `${greeting}.`} ai={{ source: ai.source, name: ai.provider ? AI_PROVIDERS[ai.provider].name : null, canConnect: m.can("setup") }} starters={starters} />;
}
