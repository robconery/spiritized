import Link from "next/link";
import { Empty, PageHead, day } from "@/components/app/fields";
import { type Order, type OrderStatus, orderNumber, orderTotal } from "@/core/orders/model";
import { money } from "@/core/plant/model";
import { requirePermission } from "../../lib/company";
import { loadOrders } from "../../lib/orders";

export const metadata = { title: "Orders" };

const CHIP: Record<OrderStatus | "late", string> = { open: "bg-spirit/15 text-warn", late: "bg-bad/10 text-bad", delivered: "bg-good/12 text-good", cancelled: "bg-sunk text-ink-4" };

export default async function Orders() {
  const m = await requirePermission("invoice");
  const { orders, customers, lots, today } = await loadOrders(m);
  const name = new Map(customers.map((c) => [c.id, c.name]));
  const open = orders.filter((o) => o.status === "open").sort((a, b) => (a.wantedOn ?? a.orderedOn).localeCompare(b.wantedOn ?? b.orderedOn));
  const done = orders.filter((o) => o.status !== "open");
  const stock = lots.filter((l) => l.facilityId === m.facility?.id && l.left > 0);

  return (
    <div>
      <PageHead title="Orders" sub="An order keeps its bottles until you deliver it. Delivery writes the invoice and records the taxpaid removal.">
        <Link href="/app/orders/prices" className="btn-secondary">
          Price lists
        </Link>
        <Link href="/app/orders/new" className="btn-primary">
          New order
        </Link>
      </PageHead>
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-8">
          <section aria-labelledby="open">
            <h2 id="open" className="mb-3 font-serif text-lg font-semibold">
              To deliver
            </h2>
            {open.length ? (
              <List orders={open} name={name} today={today} />
            ) : (
              <Empty title="Nothing to deliver" art={orders.length ? undefined : "bottle"}>
                Enter an order from a distributor, a shop or a bar and its bottles are kept for it.
              </Empty>
            )}
          </section>
          {done.length > 0 && (
            <section aria-labelledby="done">
              <h2 id="done" className="mb-3 font-serif text-lg font-semibold">
                Earlier
              </h2>
              <List orders={done.slice(0, 40)} name={name} today={today} />
            </section>
          )}
        </div>
        <section aria-labelledby="lots" className="rounded-[14px] bg-card p-5 shadow-lift">
          <h2 id="lots" className="font-serif text-lg font-semibold">
            Bottles in bond, by lot
          </h2>
          <p className="mt-1 text-sm text-ink-2">Each bottling run is a lot.</p>
          {m.plant.skus.map((s) => {
            const mine = stock.filter((l) => l.skuId === s.id);
            if (!mine.length) return null;
            return (
              <div key={s.id} className="mt-4">
                <p className="text-sm font-medium">{s.name}</p>
                <ul className="mt-1 divide-y divide-line text-sm">
                  {mine.map((l) => (
                    <li key={l.id} className="flex items-baseline justify-between gap-3 py-1.5">
                      <span className="num text-ink-2">{l.code}</span>
                      <span className="num">
                        {l.free} free{l.reserved ? <span className="text-ink-3">, {Math.min(l.reserved, l.left)} kept</span> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {!stock.length && <p className="mt-3 text-sm text-ink-3">No bottles in bond at {m.facility?.name ?? "this facility"}.</p>}
        </section>
      </div>
    </div>
  );
}

function List({ orders, name, today }: { orders: Order[]; name: Map<string, string>; today: string }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-[14px] bg-card shadow-lift">
      {orders.map((o) => {
        const late = o.status === "open" && o.wantedOn !== null && o.wantedOn < today;
        return (
          <li key={o.id}>
            <Link href={`/app/orders/${o.id}`} className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-5 py-3 text-sm hover:bg-sunk/60 sm:grid-cols-[84px_minmax(0,1fr)_130px_100px]">
              <span className="num font-semibold max-sm:hidden">{orderNumber(o.number)}</span>
              <span className="min-w-0">
                <span className="block truncate font-medium">{name.get(o.customerId) ?? "Unknown customer"}</span>
                <span className="num text-xs text-ink-3">{o.lines.reduce((s, l) => s + l.units, 0)} bottles</span>
              </span>
              <span className="max-sm:order-4 max-sm:text-right">
                <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${CHIP[late ? "late" : o.status]}`}>
                  {o.status === "open" ? (o.wantedOn ? `${late ? "Was due" : "For"} ${day(`${o.wantedOn}T12:00:00Z`)}` : "Open") : o.status === "delivered" ? `Delivered${o.deliveredOn ? ` ${day(`${o.deliveredOn}T12:00:00Z`)}` : ""}` : "Cancelled"}
                </span>
              </span>
              <span className="num text-right font-medium">{money(orderTotal(o))}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
