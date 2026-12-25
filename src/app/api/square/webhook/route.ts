import { TryLater } from "@/core/connections/model";
import { wire } from "@/wiring";

/**
 * Square calls this when a payment, order or refund changes. The signature is checked against
 * the raw body before anything is read. Square tries again for a day after anything but a 2xx.
 */
export async function POST(req: Request) {
  const app = wire();
  const body = await req.text();
  if (!(await app.verifySquareSignature(body, req.headers.get("x-square-hmacsha256-signature")))) return new Response("Invalid signature", { status: 403 });
  try {
    await app.takeSquareEvent.execute({ body });
  } catch (err) {
    if (!(err instanceof TryLater)) throw err;
    return new Response("Busy, try again", { status: 503 });
  }
  return Response.json({ received: true });
}
