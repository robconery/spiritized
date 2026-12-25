import type { PosSale } from "../agents/model";
import type { SaleMode, SquareItem, SquareLocation, Target } from "./model/mapping";
import type { BookedOrder, SquareOrder } from "./model/sales";
import type { ShelfMove } from "./model/shelf";

/** What a Square account sells and where. */
export interface SquareCatalog {
  locations(access: string): Promise<Omit<SquareLocation, "facilityId">[]>;
  items(access: string): Promise<Omit<SquareItem, "target">[]>;
}

/** Orders, read from Square. */
export interface SquareSales {
  order(access: string, orderId: string): Promise<SquareOrder | null>;
  /** One page of finished orders changed since `since`, oldest first. */
  changed(access: string, q: { locationIds: string[]; since: Date; cursor: string | null }): Promise<{ orders: SquareOrder[]; cursor: string | null }>;
}

/** Stores a company's Square setup. */
export interface SquareSetupWriter {
  /** New items arrive undecided. Matches already made stay. */
  readCatalog(i: { orgId: string; merchantId: string; locations: SquareLocation[]; items: Omit<SquareItem, "target">[]; at: Date }): Promise<void>;
  confirm(i: { orgId: string; merchantId: string; locations: SquareLocation[]; mode: SaleMode; startsOn: string; targets: { variationId: string; target: Target }[]; by: string; at: Date }): Promise<void>;
  pulled(i: { orgId: string; merchantId: string; to: Date; deep: boolean }): Promise<void>;
}

/** Puts an order on the books: in one step, its old rows go and its new ones land, unless a newer version is already there. */
export interface OrderBook {
  book(i: { order: BookedOrder; claim: string; shelf: ShelfMove[]; pos: PosSale[] }): Promise<void>;
}

/** Adds shelf rows and point-of-sale rows. An id already there is skipped. */
export interface ShelfWriter {
  add(i: { shelf: ShelfMove[]; pos: PosSale[] }): Promise<void>;
}
