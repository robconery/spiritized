import { beforeEach, describe, expect, it } from "vitest";
import { exceptions, monthOf, prevMonth } from "../ledger/model";
import { monthReports } from "../reports/model";
import { sampleCompany, type SampleCompany } from "../sample/model";
import { type AgentInputs, type Draft, holderNames, proposalEvents, runAgents } from "./model";

const now = new Date("2026-12-17T20:00:00Z");
let n = 0;
const ids = () => `id${++n}`;

function inputs(c: SampleCompany, drafts: Draft[] = []): AgentInputs {
  return { events: c.events, plant: { facilities: c.facilities, vessels: c.vessels, barrels: c.barrels, batches: c.batches, skus: c.skus }, pos: c.pos, bills: c.bills, drafts, periods: c.periods, now };
}

describe("given the sample distillery", () => {
  let c: SampleCompany;
  beforeEach(() => {
    c = sampleCompany({ ids, now, userId: "u1", userName: "Pat" });
  });

  it("then no tank, barrel or account goes below zero", () => {
    expect(exceptions(c.events, holderNames(inputs(c).plant))).toEqual([]);
  });

  it("then last month's production report balances", () => {
    expect(monthReports(c.events, c.facilities[0].id, prevMonth(monthOf(now))).reports.every((r) => r.balanced)).toBe(true);
  });

  describe("when the agents run", () => {
    let agents: string[];
    beforeEach(() => {
      agents = runAgents(inputs(c)).add.map((d) => d.agent).sort();
    });
    it("then Reconciler, Capture and Warehouse each draft work, and Close waits", () => {
      expect(agents).toEqual(["capture", "reconciler", "warehouse", "warehouse"]);
    });
  });

  describe("when every draft is approved and the agents run again", () => {
    let agents: string[];
    beforeEach(() => {
      const i = inputs(c);
      const first = runAgents(i).add.map((x, k) => ({ ...x, id: `d${k}`, orgId: c.org.id, status: "approved" as const, editedBy: null, decidedBy: "Pat", decidedAt: now, reason: null, createdAt: now }));
      const posted = first.flatMap((d) => proposalEvents(d, i, ids).map((e) => ({ ...e, orgId: c.org.id, recordedAt: now, recordedBy: "Pat", actor: "person" as const, draftId: d.id })));
      const next = { ...i, events: [...i.events, ...posted], drafts: first };
      agents = runAgents(next).add.map((d) => d.agent);
    });
    it("then Close says the month is ready", () => {
      expect(agents).toEqual(["close"]);
    });
  });
});
