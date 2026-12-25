import { holderNames } from "@/core/agents/model";
import { exportFiles, exportName } from "@/core/export/model";
import { wire } from "@/wiring";
import { requireMember } from "../../lib/company";

/** The whole company as one zip. Works on any plan and on none: a company that stopped paying still gets its records (D-044). */
export async function GET() {
  const m = await requireMember();
  if (!m.can("export")) return new Response("Ask an owner or the back office for the export.", { status: 403 });
  const app = wire();
  const now = app.now();
  const [records, events, periods] = await Promise.all([app.recordsReader.allOf(m.org.id), app.ledgerReader.forOrg(m.org.id), app.periodReader.forOrg(m.org.id)]);
  const files = exportFiles({ company: m.org.name, now, records, events, plant: m.plant, periods, names: holderNames(m.plant) });
  return new Response(await app.zip(files, now), {
    headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${exportName(m.org.name, now)}"`, "cache-control": "private, no-store" },
  });
}
