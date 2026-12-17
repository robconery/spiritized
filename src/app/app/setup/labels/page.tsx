import Link from "next/link";
import QRCode from "qrcode";
import { PrintButton } from "@/components/app/copy";
import { PageHead } from "@/components/app/fields";
import { VESSEL_KINDS } from "@/core/plant/model";
import { wire } from "@/wiring";
import { requirePermission } from "../../../lib/company";

export const metadata = { title: "QR labels" };

type Label = { id: string; title: string; kind: string; detail: string; href: string; svg: string };

export default async function Labels({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const m = await requirePermission("log");
  const { show } = await searchParams;
  const facility = m.facility;
  const base = wire().appUrl.replace(/\/$/, "");
  const vessels = m.plant.vessels.filter((v) => v.facilityId === facility?.id);
  const barrels = m.plant.barrels.filter((b) => b.facilityId === facility?.id);
  const want = show === "barrels" ? "barrels" : show === "vessels" ? "vessels" : "all";
  const qr = (path: string) => QRCode.toString(`${base}${path}`, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#211c16", light: "#00000000" } });

  const labels: Label[] = await Promise.all([
    ...(want !== "barrels" ? vessels.map(async (v) => ({ id: v.id, title: v.name, kind: VESSEL_KINDS[v.kind], detail: v.capacityGal ? `${v.capacityGal} gal` : "", href: `/app/floor/${v.id}`, svg: await qr(`/app/floor/${v.id}`) })) : []),
    ...(want !== "vessels"
      ? barrels.map(async (b) => ({ id: b.id, title: b.number, kind: "Barrel", detail: [`${b.sizeGal} gal`, b.cooperage, b.charLevel].filter(Boolean).join(" · "), href: `/app/barrels/${b.id}`, svg: await qr(`/app/barrels/${b.id}`) }))
      : []),
  ]);

  return (
    <div>
      <div className="print:hidden">
        <Link href="/app/setup" className="text-sm text-ink-3 hover:text-accent">Setup</Link>
        <PageHead title="QR labels" sub={`Stick one on each tank and barrel head at ${facility?.name ?? "your facility"}. Scanning opens what is in it, and the entry form, on any phone that is signed in.`}>
          <PrintButton>Print labels</PrintButton>
        </PageHead>
        <nav aria-label="Which labels" className="mt-4 flex gap-1.5">
          {(["all", "vessels", "barrels"] as const).map((s) => (
            <Link
              key={s}
              href={s === "all" ? "/app/setup/labels" : `/app/setup/labels?show=${s}`}
              aria-current={want === s ? "page" : undefined}
              className={`inline-flex min-h-10 items-center rounded-full px-3.5 text-sm capitalize ${want === s ? "bg-char text-paper" : "bg-sunk text-ink-2 hover:bg-sunk-2"}`}
            >
              {s}
            </Link>
          ))}
        </nav>
      </div>

      <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4 print:mt-0 print:grid-cols-3 print:gap-3">
        {labels.map((l) => (
          <li key={l.id} className="flex flex-col items-center rounded-[10px] border-2 border-ink bg-card p-4 text-center print:break-inside-avoid">
            <p className="text-[10px] font-semibold tracking-[0.16em] text-ink-3 uppercase">{l.kind}</p>
            <p className="num mt-0.5 text-xl font-bold tracking-[-0.01em]">{l.title}</p>
            <Link href={l.href} aria-label={`Open ${l.kind} ${l.title}`} className="mt-3 block w-full max-w-[150px]">
              <span aria-hidden className="block [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: l.svg }} />
            </Link>
            <p className="mt-3 min-h-4 text-[11px] text-ink-3">{l.detail}</p>
            <p className="mt-1 text-[10px] text-ink-4">{m.org.name}</p>
          </li>
        ))}
      </ul>
      {!labels.length && <p className="mt-6 text-sm text-ink-2">Nothing to label yet. Add vessels in Setup and barrels on the Barrels page.</p>}
    </div>
  );
}
