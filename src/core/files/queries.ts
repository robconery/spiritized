/** A file on its way to a browser. */
export type StoredFile = { body: ReadableStream; contentType: string; size: number; etag: string };

/** The files anyone may fetch: everything stored under `public/`. */
export interface PublicFiles {
  /** The file at /files/<path>, or null when there is none. */
  open(path: string): Promise<StoredFile | null>;
}
