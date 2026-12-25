import type { PeriodReader } from "../close/queries";
import { batchIdOf, checkPostable } from "../floor/model/entries";
import type { Materials } from "../floor/model";
import { InvalidEntry } from "../ledger/model";
import type { EventLog } from "../ledger/ports";
import type { Clock, IdGen } from "../shared/ports";
import { type Role, must } from "../tenancy/model";
import { type FacilityKind, type VesselKind, barrelNumbers, cleanName, newMash } from "./model";
import type { BatchLog, CatalogWriter, PlantWriter } from "./ports";
import type { PlantReader } from "./queries";

type Who = { orgId: string; userId: string; name: string; role: Role };

/** Adds a facility: another distillery, a tasting room or a warehouse. */
export class AddFacility {
  constructor(private readonly d: { plant: PlantWriter; ids: IdGen; clock: Clock }) {}
  async execute(input: { who: Who; name: string; kind: FacilityKind; registry: string | null; location: string | null }): Promise<string> {
    must(input.who, "setup");
    const id = `f_${this.d.ids.next()}`;
    await this.d.plant.addFacility({
      id,
      orgId: input.who.orgId,
      name: cleanName(input.name, "facility"),
      kind: input.kind,
      registry: input.registry?.trim().toUpperCase() || null,
      location: input.location?.trim() || null,
    });
    return id;
  }
}

/** Adds a vessel to a facility. */
export class AddVessel {
  constructor(private readonly d: { plant: PlantWriter; reader: PlantReader; ids: IdGen }) {}
  async execute(input: { who: Who; facilityId: string; name: string; kind: VesselKind; capacityGal: number | null }): Promise<string> {
    must(input.who, "setup");
    const plant = await this.d.reader.forOrg(input.who.orgId);
    if (!plant.facilities.some((f) => f.id === input.facilityId)) throw new InvalidEntry("Pick one of your facilities.");
    const id = `v_${this.d.ids.next()}`;
    await this.d.plant.addVessels([{ id, orgId: input.who.orgId, facilityId: input.facilityId, name: cleanName(input.name, "vessel"), kind: input.kind, capacityGal: input.capacityGal }]);
    return id;
  }
}

/** Adds empty barrels with numbers from a prefix. */
export class AddBarrels {
  constructor(private readonly d: { plant: PlantWriter; reader: PlantReader; ids: IdGen }) {}
  async execute(input: { who: Who; facilityId: string; prefix: string; start: number; count: number; sizeGal: number; cooperage: string | null; charLevel: string | null; rack: string | null }): Promise<void> {
    must(input.who, "log");
    const plant = await this.d.reader.forOrg(input.who.orgId);
    if (!plant.facilities.some((f) => f.id === input.facilityId)) throw new InvalidEntry("Pick one of your facilities.");
    const taken = new Set(plant.barrels.map((b) => b.number));
    const numbers = barrelNumbers(input.prefix, input.start, input.count);
    const clash = numbers.find((n) => taken.has(n));
    if (clash) throw new InvalidEntry(`Barrel ${clash} already exists. Start the numbers higher.`);
    if (!(input.sizeGal > 0 && input.sizeGal <= 200)) throw new InvalidEntry("Barrel size should be between 1 and 200 gallons.");
    await this.d.plant.addBarrels(
      numbers.map((number) => ({
        id: `b_${this.d.ids.next()}`,
        orgId: input.who.orgId,
        facilityId: input.facilityId,
        number,
        sizeGal: input.sizeGal,
        cooperage: input.cooperage?.trim() || null,
        charLevel: input.charLevel?.trim() || null,
        rack: input.rack?.trim() || null,
      })),
    );
  }
}

/** Starts a mash in a fermenter: a batch and its first ledger entry. Refuses a closed month. */
export class StartMash {
  constructor(private readonly d: { batches: BatchLog; log: EventLog; reader: PlantReader; periods: PeriodReader; ids: IdGen; clock: Clock }) {}
  async execute(input: { who: Who; facilityId: string; vesselId: string; spirit: string; recipe: string | null; gallons: number; gravity: number | null; at: Date; materials?: Materials }): Promise<string> {
    must(input.who, "log");
    const [plant, periods] = await Promise.all([this.d.reader.forOrg(input.who.orgId), this.d.periods.forOrg(input.who.orgId)]);
    const id = batchIdOf(this.d.ids.next());
    const { who, ...mash } = input;
    const { batch, event } = newMash({ ...mash, id, eventId: this.d.ids.next(), plant, by: who.name });
    checkPostable([event], plant, periods);
    await this.d.batches.start([batch]);
    await this.d.log.append([{ ...event, orgId: who.orgId, recordedAt: this.d.clock.now(), recordedBy: who.name, actor: "person", draftId: null }]);
    return id;
  }
}

/** Adds a product: what gets bottled, sold and invoiced. */
export class AddSku {
  constructor(private readonly d: { catalog: CatalogWriter; reader: PlantReader; ids: IdGen }) {}
  async execute(input: { who: Who; code: string; name: string; sizeMl: number; proof: number; priceCents: number; casePack?: number }): Promise<string> {
    must(input.who, "setup");
    const plant = await this.d.reader.forOrg(input.who.orgId);
    const code = input.code.trim().toUpperCase();
    if (!code) throw new InvalidEntry("Give the product a short code, like BRB-750.");
    if (plant.skus.some((s) => s.code === code)) throw new InvalidEntry(`${code} already exists.`);
    if (!(input.sizeMl > 0)) throw new InvalidEntry("Bottle size in mL, like 750.");
    if (!(input.proof > 0 && input.proof <= 200)) throw new InvalidEntry("Proof must be between 0 and 200.");
    if (!(input.priceCents >= 0)) throw new InvalidEntry("Price can't be negative.");
    const casePack = cleanCasePack(input.casePack ?? 6);
    const id = `s_${this.d.ids.next()}`;
    await this.d.catalog.addSku({ id, orgId: input.who.orgId, code, name: cleanName(input.name, "product"), sizeMl: input.sizeMl, proof: input.proof, priceCents: Math.round(input.priceCents), casePack });
    return id;
  }
}

/** Changes what a product sells for and how many bottles are in its case. */
export class RepriceSku {
  constructor(private readonly d: { catalog: CatalogWriter; reader: PlantReader }) {}
  async execute(input: { who: Who; id: string; priceCents: number; casePack: number }): Promise<void> {
    must(input.who, "setup");
    const plant = await this.d.reader.forOrg(input.who.orgId);
    if (!plant.skus.some((s) => s.id === input.id)) throw new InvalidEntry("That product wasn't found.");
    if (!(input.priceCents >= 0)) throw new InvalidEntry("Price can't be negative.");
    await this.d.catalog.reprice({ id: input.id, orgId: input.who.orgId, priceCents: Math.round(input.priceCents), casePack: cleanCasePack(input.casePack) });
  }
}

function cleanCasePack(n: number): number {
  if (!Number.isInteger(n) || n < 1 || n > 144) throw new InvalidEntry("Bottles in a case is a whole number, like 6 or 12.");
  return n;
}

/** Moves a barrel to another rack. */
export class MoveBarrel {
  constructor(private readonly d: { catalog: CatalogWriter }) {}
  async execute(input: { who: Who; barrelId: string; rack: string }): Promise<void> {
    must(input.who, "log");
    if (!input.rack.trim()) throw new InvalidEntry("Which rack?");
    await this.d.catalog.moveBarrel(input.who.orgId, input.barrelId, input.rack.trim());
  }
}
