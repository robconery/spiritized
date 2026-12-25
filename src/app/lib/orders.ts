import { type Order, lotsOf, priceFor } from "@/core/orders/model";
import { wire } from "@/wiring";
import type { MemberContext } from "./company";

/** Orders with everything their screens need: customers with their prices, and lots with what is free. */
export async function loadOrders(m: MemberContext, except?: string) {
  const app = wire();
  const [orders, lists, customers, events] = await Promise.all([app.orderReader.orders(m.org.id), app.orderReader.priceLists(m.org.id), app.salesReader.customers(m.org.id), app.ledgerReader.forOrg(m.org.id)]);
  const lots = lotsOf(events, m.plant.skus, orders.filter((o: Order) => o.id !== except));
  const here = lots.filter((l) => l.facilityId === m.facility?.id);
  return {
    orders,
    lists,
    customers,
    lots,
    today: app.now().toISOString().slice(0, 10),
    form: {
      customers: customers.map((c) => ({ id: c.id, name: c.name, prices: Object.fromEntries(m.plant.skus.map((s) => [s.id, priceFor(s, lists.find((l) => l.id === c.priceListId))])) })),
      products: m.plant.skus.map((s) => ({ id: s.id, name: s.name, casePack: s.casePack, lots: here.filter((l) => l.skuId === s.id && l.free > 0).map((l) => ({ id: l.id, code: l.code, free: l.free })) })),
    },
  };
}
