import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHead } from "@/components/app/fields";
import { OrderForm } from "@/components/app/order-form";
import { orderNumber } from "@/core/orders/model";
import { requirePermission } from "../../../../lib/company";
import { loadOrders } from "../../../../lib/orders";

export const metadata = { title: "Change an order" };

export default async function EditOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requirePermission("invoice");
  // This order's own bottles count as free while it is changed.
  const { orders, form } = await loadOrders(m, id);
  const o = orders.find((x) => x.id === id);
  if (!o) notFound();
  if (o.status !== "open") redirect(`/app/orders/${o.id}`);
  return (
    <div>
      <Link href={`/app/orders/${o.id}`} className="text-sm text-ink-3 hover:text-accent">
        Back to the order
      </Link>
      <PageHead title={`Change ${orderNumber(o.number)}`} />
      <div className="mt-6">
        <OrderForm
          {...form}
          id={o.id}
          facilityId={o.facilityId}
          initial={{ customerId: o.customerId, orderedOn: o.orderedOn, wantedOn: o.wantedOn ?? "", notes: o.notes ?? "", lines: o.lines.map((l) => ({ skuId: l.skuId, units: String(l.units), price: (l.unitCents / 100).toFixed(2), lotId: "" })) }}
        />
      </div>
    </div>
  );
}
