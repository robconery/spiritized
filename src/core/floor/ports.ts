/** Hears what happened to each floor entry, so the phone can clear it or ask a person to look. */
export interface EntryReceipts {
  posted(entryId: string): void;
  refused(entryId: string, reason: string): void;
}
