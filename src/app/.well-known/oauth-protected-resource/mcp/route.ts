import { json, originOf, preflight, resourceMetadata } from "../../../lib/mcp/oauth-http";

export const GET = (req: Request) => json(resourceMetadata(originOf(req)));
export const OPTIONS = preflight;
