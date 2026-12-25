import { z } from "zod";
import { memberOf } from "@/app/lib/company";
import { ENTRY_KINDS, type FloorEntry } from "@/core/floor/model/entries";
import type { Receipt } from "@/core/floor/model/outbox";
import { NotAllowed, NotAMember, ReadOnlyCompany } from "@/core/tenancy/model";
import { wire } from "@/wiring";

const MAX_ENTRIES = 100;
const Envelope = z.object({ userId: z.string(), entries: z.array(z.looseObject({ id: z.uuid() })).max(MAX_ENTRIES), more: z.boolean().default(false) });
const Entry = z.object({
  id: z.uuid(),
  orgId: z.string().max(100),
  kind: z.enum(ENTRY_KINDS),
  fields: z.array(z.tuple([z.string().max(100), z.string().max(5000)])).max(400),
  madeAt: z.string().max(40),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const answer = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Only this site's own pages may post: the browser's Origin must be ours. */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  return origin !== null && URL.canParse(origin) && new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
}

/** Tells the phone the server is within reach and who is signed in. */
export async function GET(req: Request) {
  const user = await wire().currentUser(req.headers);
  return answer({ at: wire().now().toISOString(), userId: user?.id ?? null });
}

/**
 * Takes entries from a phone's outbox. Each names its company, and the signed-in person must
 * belong to it. Answers with a receipt per entry; sending the same entries again is safe.
 */
export async function POST(req: Request) {
  const app = wire();
  const user = await app.currentUser(req.headers);
  if (!user || !sameOrigin(req)) return answer({ error: "Sign in again." }, 401);
  const parsed = Envelope.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return answer({ error: "Send entries as a list." }, 400);
  // Someone else signed in on this phone since: their name must not go on these entries.
  if (parsed.data.userId !== user.id) return answer({ error: "These entries belong to someone else." }, 401);

  const results: Receipt[] = [];
  const byOrg = new Map<string, FloorEntry[]>();
  for (const raw of parsed.data.entries) {
    const e = Entry.safeParse(raw);
    if (e.success) byOrg.set(e.data.orgId, [...(byOrg.get(e.data.orgId) ?? []), e.data]);
    else results.push({ id: raw.id, ok: false, reason: "This entry can't be read. Log it again." });
  }
  const receipts = {
    posted: (id: string) => void results.push({ id, ok: true }),
    refused: (id: string, reason: string) => void results.push({ id, ok: false, reason }),
  };
  for (const [orgId, entries] of byOrg) {
    try {
      const who = await memberOf(user, orgId);
      if (!who) throw new NotAMember();
      await app.postFloorEntries.execute({ who, entries, receipts });
    } catch (err) {
      if (!(err instanceof NotAMember || err instanceof NotAllowed || err instanceof ReadOnlyCompany)) throw err;
      for (const e of entries) receipts.refused(e.id, err.message);
      continue;
    }
    // The agents look again once the last batch is in. The entries are safe either way.
    if (!parsed.data.more) await app.runAgents.execute({ orgId }).catch((err: unknown) => app.log.error("[floor] agents failed after a sync", { error: String(err) }));
  }
  return answer({ at: app.now().toISOString(), results });
}
