import { CUSTOMER_KINDS } from "@/core/sales/model";
import { Field } from "./fields";

/** The fields for adding or changing a customer. */
export function CustomerFields({ c }: { c?: { name: string; kind: string; email: string | null; phone: string | null; address: string | null; terms: number } }) {
  return (
    <>
      <Field label="Name">
        <input name="name" required defaultValue={c?.name} className="field" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Kind">
          <select name="kind" defaultValue={c?.kind ?? "retailer"} className="field">
            {Object.entries(CUSTOMER_KINDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Terms (days)">
          <input name="terms" inputMode="numeric" defaultValue={c?.terms ?? 30} className="field num" />
        </Field>
      </div>
      <Field label="Email">
        <input name="email" type="email" defaultValue={c?.email ?? ""} className="field" />
      </Field>
      <Field label="Phone">
        <input name="phone" type="tel" defaultValue={c?.phone ?? ""} className="field" />
      </Field>
      <Field label="Billing address">
        <textarea name="address" rows={2} defaultValue={c?.address ?? ""} className="field" />
      </Field>
    </>
  );
}
