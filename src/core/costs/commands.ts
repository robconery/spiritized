import type { Actor } from "../floor/commands";
import { InvalidEntry } from "../ledger/model";
import type { PlantReader } from "../plant/queries";
import { MATERIALS, type MaterialId } from "../reports/model";
import { must } from "../tenancy/model";
import { type CostRate, OPENING, PROCESS, barrelKey, materialKey, packKey, rateName } from "./model";
import type { CostRateWriter } from "./ports";

/** Sets what things cost from a month on. Blank prices are left as they were. */
export class SetCostRates {
  constructor(private readonly d: { plant: PlantReader; writer: CostRateWriter }) {}

  async execute(input: { who: Actor; from: string; prices: Record<string, string> }): Promise<void> {
    must(input.who, "close");
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(input.from)) throw new InvalidEntry("Pick the month these prices start.");
    const { skus } = await this.d.plant.forOrg(input.who.orgId);
    const known = new Set([PROCESS, OPENING, barrelKey("new"), barrelKey("used"), ...(Object.keys(MATERIALS) as MaterialId[]).map(materialKey), ...skus.map((s) => packKey(s.id))]);
    const rates: CostRate[] = [];
    for (const [key, raw] of Object.entries(input.prices)) {
      const text = raw.replace(/[$,\s]/g, "");
      if (!text) continue;
      if (!known.has(key)) throw new InvalidEntry("One of the prices is for something that isn't here.");
      const dollars = Number(text);
      if (!Number.isFinite(dollars) || dollars < 0 || dollars > 1_000_000) throw new InvalidEntry(`${rateName(key, skus)}: type a price of zero or more.`);
      rates.push({ key, dollars, from: input.from });
    }
    if (!rates.length) throw new InvalidEntry("Type at least one price.");
    await this.d.writer.set(input.who.orgId, rates);
  }
}
