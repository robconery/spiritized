import { finishSignIn } from "@/app/lib/connect";

/** Square sends the browser here after someone allows access. Register this address in the Square Developer Console. */
export const GET = (req: Request) => finishSignIn(req, "square");
