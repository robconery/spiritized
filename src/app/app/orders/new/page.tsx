import Link from "next/link";
import { Empty, PageHead } from "@/components/app/fields";
import { OrderForm } from "@/components/app/order-form";
import { requirePermission } from "../../../lib/company";
import { loadOrders } from "../../../lib/orders";

export const metadata = { title: "New order" };

export default async function NewOrder({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  const m = await requirePermission("invoice");
  const { customer } = await searchParams;
  const { form, today, customers } = await loadOrders(m);
  return (
    <div>
      <Link href="/app/orders" className="text-sm text-ink-3 hover:text-accent">
        All orders
      </Link>
      <PageHead title="New order" sub={m.facility ? `Bottles are kept from what is in bond at ${m.facility.name}.` : undefined} />
      <div className="mt-6">
        {!m.facility || !customers.length ? (
          <Empty title={m.facility ? "Add a customer first" : "Add a facility first"} action={<Link href={m.facility ? "/app/invoices#customers" : "/app/setup"} className="btn-secondary">{m.facility ? "Add a customer" : "Open Setup"}</Link>} />
        ) : (
          <OrderForm {...form} facilityId={m.facility.id} initial={{ customerId: customers.some((c) => c.id === customer) ? (customer ?? "") : "", orderedOn: today, wantedOn: "", notes: "", lines: [] }} />
        )}
      </div>
    </div>
  );
}
