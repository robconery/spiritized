/**
 * File storage has one rule: only keys under `public/` are ever served to a browser,
 * at /files/<path>. Anything else in the bucket is private until a feature adds its
 * own route that checks who is asking.
 */
const PUBLIC_PREFIX = "public/";
const SAFE_PATH = /^[A-Za-z0-9][A-Za-z0-9/_.-]*$/;

/** The storage key for a public file path, or null when the path is not safe to use. */
export function publicKey(path: string): string | null {
  return SAFE_PATH.test(path) && !path.includes("..") && !path.includes("//") ? `${PUBLIC_PREFIX}${path}` : null;
}

/** The address a browser uses for a public file. Pass a version so a replaced file is fetched again. */
export function publicUrl(path: string, version?: number): string {
  return `/files/${path}${version === undefined ? "" : `?v=${version}`}`;
}

export type ImageType = "image/png" | "image/jpeg" | "image/webp" | "image/gif";

/** What an upload really is, read from its first bytes. Never trust the type the browser claims. */
export function sniffImage(body: ArrayBuffer): ImageType | null {
  const b = new Uint8Array(body.slice(0, 12));
  const starts = (...sig: number[]) => sig.every((v, i) => b[i] === v);
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x47, 0x49, 0x46, 0x38)) return "image/gif";
  if (starts(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}
