import type { Order, PriceList } from "./model";

/** Keeps orders. */
export interface OrderWriter {
  add(o: Order): Promise<void>;
  /** Rewrites an open order. */
  replace(o: Order): Promise<void>;
  /** Closes an open order as delivered or cancelled. */
  settle(orgId: string, id: string, how: { status: "delivered"; deliveredOn: string; invoiceId: string } | { status: "cancelled" }): Promise<void>;
}

/** Keeps price lists and who buys from them. */
export interface PriceListWriter {
  keep(list: PriceList): Promise<void>;
  assign(orgId: string, customerId: string, listId: string | null): Promise<void>;
}
