import type { Field } from "@/core/floor/model/entries";
import type { OutboxEntry } from "@/core/floor/model/outbox";

/** The phone's own storage for the floor: the outbox, half-typed forms, and when it last sent. */
type Stores = {
  entries: OutboxEntry;
  drafts: { key: string; fields: Field[] };
  meta: { key: string; value: string };
};
const NAME = "proofline-floor";

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  return (opening ??= new Promise<IDBDatabase>((yes, no) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("entries", { keyPath: "id" });
      req.result.createObjectStore("drafts", { keyPath: "key" });
      req.result.createObjectStore("meta", { keyPath: "key" });
    };
    req.onsuccess = () => {
      const close = () => ((opening = null), req.result.close());
      req.result.onversionchange = close;
      req.result.onclose = () => (opening = null);
      yes(req.result);
    };
    req.onerror = () => no(req.error);
  }).catch((err: unknown) => {
    opening = null;
    throw err;
  }));
}

/** Runs one write. Resolves once it is on disk, so a dead battery can't take it back. */
async function write(stores: (keyof Stores)[], run: (tx: IDBTransaction) => void): Promise<void> {
  const db = await open();
  await new Promise<void>((yes, no) => {
    const tx = db.transaction(stores, "readwrite", { durability: "strict" });
    tx.oncomplete = () => yes();
    tx.onerror = tx.onabort = () => no(tx.error);
    run(tx);
  });
}

export async function readAll<S extends keyof Stores>(store: S): Promise<Stores[S][]> {
  const db = await open();
  return new Promise((yes, no) => {
    const req = db.transaction(store).objectStore(store).getAll();
    req.onsuccess = () => yes(req.result as Stores[S][]);
    req.onerror = () => no(req.error);
  });
}

export async function readOne<S extends keyof Stores>(store: S, key: string): Promise<Stores[S] | undefined> {
  const db = await open();
  return new Promise((yes, no) => {
    const req = db.transaction(store).objectStore(store).get(key);
    req.onsuccess = () => yes(req.result as Stores[S] | undefined);
    req.onerror = () => no(req.error);
  });
}

export const put = <S extends keyof Stores>(store: S, row: Stores[S]) => write([store], (tx) => void tx.objectStore(store).put(row));
export const drop = (store: keyof Stores, keys: string[]) => write([store], (tx) => keys.forEach((k) => tx.objectStore(store).delete(k)));

/** Changes entries that are still there. One discarded meanwhile stays gone. */
export const change = (ids: string[], next: (e: OutboxEntry) => OutboxEntry) =>
  write(["entries"], (tx) => {
    const store = tx.objectStore("entries");
    for (const id of ids) {
      const req = store.get(id);
      req.onsuccess = () => void (req.result && store.put(next(req.result as OutboxEntry)));
    }
  });

/** Forgets what is safe to forget: half-typed forms, send times and entries the ledger already has. */
export const forgetSettled = () =>
  write(["entries", "drafts", "meta"], (tx) => {
    tx.objectStore("drafts").clear();
    tx.objectStore("meta").clear();
    const req = tx.objectStore("entries").openCursor();
    req.onsuccess = () => {
      if (!req.result) return;
      if ((req.result.value as OutboxEntry).status === "sent") req.result.delete();
      req.result.continue();
    };
  });

export const forgetAll = () => write(["entries", "drafts", "meta"], (tx) => (["entries", "drafts", "meta"] as const).forEach((s) => tx.objectStore(s).clear()));
