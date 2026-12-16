import { wire } from "@/wiring";

// Better Auth's endpoints: code sign-in, OAuth callbacks, sessions, sign out.
export const GET = (request: Request) => wire().authHandler(request);
export const POST = (request: Request) => wire().authHandler(request);
