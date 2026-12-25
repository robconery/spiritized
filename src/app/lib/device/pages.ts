import { forgetAll, forgetSettled } from "./db";

/** The floor page kept on the phone (public/sw.js), and when to forget it. */
const OWNER = "proofline-device-owner";
const CACHES = ["proofline-floor-page", "proofline-floor-shell"];

/** Forgets the kept pages. The files they load are public, but go too. */
export async function forgetPages() {
  if ("caches" in window) await Promise.all(CACHES.map((c) => caches.delete(c)));
}

/**
 * On sign-out: forgets the kept page, half-typed forms and what was sent. Entries still waiting
 * are never thrown away: they stay on the phone, unseen, until the person who made them signs in.
 */
export async function forgetDevice() {
  await Promise.allSettled([forgetPages(), forgetSettled()]);
  localStorage.removeItem(OWNER);
}

/** When the account is deleted: everything goes, waiting entries too. */
export async function wipeDevice() {
  await Promise.allSettled([forgetPages(), forgetAll()]);
  localStorage.removeItem(OWNER);
}

let settled: { key: string; done: Promise<void> } | null = null;
/** Makes sure what is kept on this phone belongs to this person in this company. Wait for it before keeping anything new. */
export function settleOwner(userId: string, orgId: string): Promise<void> {
  const key = `${userId}|${orgId}`;
  if (settled?.key !== key) {
    settled = {
      key,
      done: (async () => {
        const last = localStorage.getItem(OWNER);
        if (last && last !== key) await Promise.allSettled([forgetPages(), forgetSettled()]);
        localStorage.setItem(OWNER, key);
      })(),
    };
  }
  return settled.done;
}

/** Keeps the floor page the server rendered at `stamp`, with every public file it loaded. */
export async function keepFloor(stamp: string) {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("/sw.js", { scope: "/app/floor", updateViaCache: "none" });
    const reg = await navigator.serviceWorker.getRegistration("/app/floor");
    const worker = reg?.active ?? (await activeWorker(reg));
    const assets = performance
      .getEntriesByType("resource")
      .map((r) => new URL(r.name))
      .filter((u) => u.origin === location.origin)
      .map((u) => u.pathname);
    worker?.postMessage({ type: "keep", stamp, assets });
  } catch {
    /* No service worker here. The outbox still works while the page is open. */
  }
}

function activeWorker(reg: ServiceWorkerRegistration | undefined): Promise<ServiceWorker | null> {
  const sw = reg?.installing ?? reg?.waiting;
  if (!sw) return Promise.resolve(reg?.active ?? null);
  return new Promise((yes) => {
    const check = () => {
      if (sw.state === "activated") yes(sw);
      else if (sw.state === "redundant") yes(null);
    };
    sw.addEventListener("statechange", check);
    check();
  });
}
