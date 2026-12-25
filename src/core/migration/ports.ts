import type { ImportFile, Migration } from "./model";

/** Turns an uploaded file into rows of text. Knows CSV, tab-separated text and Excel workbooks. */
export interface SheetReader {
  rowsOf(file: { name: string; bytes: ArrayBuffer }): Promise<string[][]>;
}

/** Keeps uploaded files and what people decided about them. */
export interface ImportFileWriter {
  add(file: ImportFile): Promise<void>;
  /** Saves the columns, words and row fixes a person set. */
  decide(orgId: string, id: string, change: Partial<Pick<ImportFile, "kind" | "mapping" | "types" | "fixes" | "postedAt" | "postedBy">>): Promise<void>;
  remove(orgId: string, id: string): Promise<void>;
}

/** Keeps a facility's move. */
export interface MigrationWriter {
  /** Starts the move, or changes what is known about it. */
  keep(m: Migration): Promise<void>;
}
