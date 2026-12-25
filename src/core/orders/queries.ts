import type { Order, PriceList } from "./model";

/** A company's orders, newest first, and its price lists. */
export interface OrderReader {
  orders(orgId: string): Promise<Order[]>;
  priceLists(orgId: string): Promise<PriceList[]>;
}
