export type FileUpload = { key: string; body: ArrayBuffer; contentType: string };

/** Puts files into storage and takes them out. Writes only. */
export interface FileWriter {
  /** Stores the file under its key, replacing whatever was there. */
  put(file: FileUpload): Promise<void>;
  /** Removes the file. Does nothing when there is none. */
  remove(key: string): Promise<void>;
}
