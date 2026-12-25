import { type Materials, mashEvent } from "../floor/model";
import { InvalidEntry } from "../ledger/model";
import type { EventLog } from "../ledger/ports";
import type { Clock, IdGen } from "../shared/ports";
import { type Role, must } from "../tenancy/model";
import { type FacilityKind, type VesselKind, barrelNumbers, cleanName } from "./model";
import type { CatalogWriter, PlantWriter } from "./ports";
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

/** Starts a mash in a fermenter: a batch and its first ledger entry. */
export class StartMash {
  constructor(private readonly d: { catalog: CatalogWriter; log: EventLog; reader: PlantReader; ids: IdGen; clock: Clock }) {}
  async execute(input: { who: Who; facilityId: string; vesselId: string; spirit: string; recipe: string | null; gallons: number; gravity: number | null; at: Date; materials?: Materials }): Promise<string> {
    must(input.who, "log");
    const plant = await this.d.reader.forOrg(input.who.orgId);
    const vessel = plant.vessels.find((v) => v.id === input.vesselId && v.facilityId === input.facilityId);
    if (!vessel) throw new InvalidEntry("Pick a fermenter at this facility.");
    if (!input.spirit.trim()) throw new InvalidEntry("What are you making?");
    if (!(input.gallons > 0)) throw new InvalidEntry("How many gallons went into the fermenter?");
    const year = input.at.getUTCFullYear() % 100;
    const seq = plant.batches.filter((b) => b.code.startsWith(`${year}-`)).length + 1;
    const code = `${year}-${String(seq).padStart(3, "0")}`;
    const id = `m_${this.d.ids.next()}`;
    await this.d.catalog.addBatch({ id, orgId: input.who.orgId, facilityId: input.facilityId, code, spirit: input.spirit.trim(), recipe: input.recipe?.trim() || null, vesselId: vessel.id, gallons: input.gallons, startedAt: input.at, createdBy: input.who.name });
    const ev = mashEvent({ id: this.d.ids.next(), facilityId: input.facilityId, at: input.at, batchId: id, vesselId: vessel.id, gallons: input.gallons, gravity: input.gravity, recipe: input.recipe, spirit: input.spirit.trim(), materials: input.materials });
    await this.d.log.append([{ ...ev, orgId: input.who.orgId, recordedAt: this.d.clock.now(), recordedBy: input.who.name, actor: "person", draftId: null }]);
    return id;
  }
}

/** Adds a product: what gets bottled, sold and invoiced. */
export class AddSku {
  constructor(private readonly d: { catalog: CatalogWriter; reader: PlantReader; ids: IdGen }) {}
  async execute(input: { who: Who; code: string; name: string; sizeMl: number; proof: number; priceCents: number }): Promise<string> {
    must(input.who, "setup");
    const plant = await this.d.reader.forOrg(input.who.orgId);
    const code = input.code.trim().toUpperCase();
    if (!code) throw new InvalidEntry("Give the product a short code, like BRB-750.");
    if (plant.skus.some((s) => s.code === code)) throw new InvalidEntry(`${code} already exists.`);
    if (!(input.sizeMl > 0)) throw new InvalidEntry("Bottle size in mL, like 750.");
    if (!(input.proof > 0 && input.proof <= 200)) throw new InvalidEntry("Proof must be between 0 and 200.");
    if (!(input.priceCents >= 0)) throw new InvalidEntry("Price can't be negative.");
    const id = `s_${this.d.ids.next()}`;
    await this.d.catalog.addSku({ id, orgId: input.who.orgId, code, name: cleanName(input.name, "product"), sizeMl: input.sizeMl, proof: input.proof, priceCents: Math.round(input.priceCents) });
    return id;
  }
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
