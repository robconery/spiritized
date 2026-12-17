import type { AgentInputs } from "@/core/agents/model";
import { wire } from "@/wiring";
import type { MemberContext } from "./company";

/** Everything the agents and the desk screens read for one company, loaded together. */
export async function loadCompany(m: MemberContext): Promise<AgentInputs> {
  const app = wire();
  const [events, pos, bills, drafts, periods] = await Promise.all([
    app.ledgerReader.forOrg(m.org.id),
    app.inputsReader.posSales(m.org.id),
    app.inputsReader.bills(m.org.id),
    app.draftReader.forOrg(m.org.id),
    app.periodReader.forOrg(m.org.id),
  ]);
  return { events, plant: m.plant, pos, bills, drafts, periods, now: app.now() };
}
