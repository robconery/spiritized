"use client";

import { useSyncExternalStore } from "react";
import { EMPTY, snapshot, subscribe } from "@/app/lib/device/outbox";

/** The outbox on this phone. On the server, and until the page is awake, it is empty. */
export const useOutbox = () => useSyncExternalStore(subscribe, snapshot, () => EMPTY);

const never = () => () => {};
/** False while the page is still waking up, when a form would be lost if someone submitted it. */
export const useAwake = () => useSyncExternalStore(never, () => true, () => false);
