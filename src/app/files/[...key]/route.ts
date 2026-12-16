import { wire } from "@/wiring";

/**
 * Serves the public files in storage: /files/<path> is the object `public/<path>` in the
 * R2 bucket. Cloudflare caches it at the edge, so this doubles as the app's CDN. Links
 * carry a version (?v=...) when a file can be replaced, which is why a year is safe.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  const file = await wire().publicFiles.open(key.join("/"));
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(file.body, {
    headers: {
      "content-type": file.contentType,
      "content-length": String(file.size),
      etag: file.etag,
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}
