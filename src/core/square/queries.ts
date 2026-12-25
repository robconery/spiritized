import type { SaleMode, SquareItem, SquareLocation } from "./model/mapping";
import type { BookedOrder } from "./model/sales";
import type { ShelfMove, ShelfTotal } from "./model/shelf";

export type SquareSetup = {
  orgId: string;
  merchantId: string;
  locations: SquareLocation[];
  mode: SaleMode | null;
  startsOn: string | null;
  confirmedAt: Date | null;
  confirmedBy: string | null;
  itemsReadAt: Date;
  pulledTo: Date | null;
  deepPulledTo: Date | null;
};

/** One Square account's setup in one company. */
export interface SquareSetupReader {
  setup(orgId: string, merchantId: string): Promise<SquareSetup | null>;
  items(orgId: string, merchantId: string): Promise<SquareItem[]>;
}

/** Square orders already on the books. */
export interface BookedOrders {
  byId(orgId: string, orderIds: string[]): Promise<BookedOrder[]>;
  /** Orders with lines nobody has matched yet, oldest first. */
  waiting(orgId: string, limit: number): Promise<BookedOrder[]>;
  /** The newest orders, for the screen. */
  recent(orgId: string, limit: number): Promise<BookedOrder[]>;
}

/** Tasting-room stock going out. */
export interface ShelfReader {
  totals(orgId: string): Promise<ShelfTotal[]>;
  recent(orgId: string, limit: number): Promise<ShelfMove[]>;
  /** Pours sold straight from bond, for working out which bottles they opened. */
  bondPours(orgId: string, facilityId: string, skuId: string): Promise<{ on: string; ml: number }[]>;
}
