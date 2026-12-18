import { json, originOf, preflight, serverMetadata } from "../../lib/mcp/oauth-http";

export const GET = (req: Request) => json(serverMetadata(originOf(req)));
export const OPTIONS = preflight;
