import { publicKey } from "../../core/files/model";
import type { FileUpload, FileWriter } from "../../core/files/ports";
import type { PublicFiles } from "../../core/files/queries";

/** Writes to the R2 bucket bound as FILES in cloudflare.config.ts. */
export class R2FileWriter implements FileWriter {
  constructor(private readonly bucket: R2Bucket) {}

  async put(file: FileUpload) {
    await this.bucket.put(file.key, file.body, { httpMetadata: { contentType: file.contentType } });
  }

  async remove(key: string) {
    await this.bucket.delete(key);
  }
}

/** Reads the public part of the bucket. A path outside `public/` can't be asked for. */
export class R2PublicFiles implements PublicFiles {
  constructor(private readonly bucket: R2Bucket) {}

  async open(path: string) {
    const key = publicKey(path);
    const object = key ? await this.bucket.get(key) : null;
    if (!object) return null;
    return {
      body: object.body,
      contentType: object.httpMetadata?.contentType ?? "application/octet-stream",
      size: object.size,
      etag: object.httpEtag,
    };
  }
}
