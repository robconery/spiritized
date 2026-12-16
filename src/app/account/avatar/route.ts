import { InvalidAvatar, MAX_AVATAR_BYTES } from "@/core/account/model";
import { wire } from "@/wiring";

const json = (status: number, message: string) => Response.json({ ok: status < 400, message }, { status });

/** Only this site's own pages may change a picture: the browser's Origin must be ours. */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  return origin !== null && new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
}

/** Uploads a profile picture. The body is the file itself. */
export async function POST(req: Request) {
  const app = wire();
  const user = await app.currentUser(req.headers);
  if (!user || !sameOrigin(req)) return json(401, "Sign in again.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_AVATAR_BYTES) return json(413, "That picture is over 2 MB. Pick a smaller one.");
  try {
    await app.setAvatar.execute({ userId: user.id, body: await req.arrayBuffer() });
  } catch (err) {
    if (err instanceof InvalidAvatar) return json(400, err.message);
    app.log.error("[account] saving a picture failed", { error: String(err) });
    return json(500, "We couldn't save that picture. Try again in a minute.");
  }
  return json(200, "Saved.");
}

export async function DELETE(req: Request) {
  const app = wire();
  const user = await app.currentUser(req.headers);
  if (!user || !sameOrigin(req)) return json(401, "Sign in again.");
  await app.removeAvatar.execute({ userId: user.id });
  return json(200, "Removed.");
}
