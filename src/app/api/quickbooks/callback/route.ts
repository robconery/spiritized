import { finishSignIn } from "@/app/lib/connect";

/** Intuit sends the browser here after someone allows access. Register this address in the Intuit Developer Portal. */
export const GET = (req: Request) => finishSignIn(req, "quickbooks");
