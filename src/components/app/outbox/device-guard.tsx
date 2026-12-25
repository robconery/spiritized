"use client";

import { useEffect } from "react";
import { settleOwner } from "@/app/lib/device/pages";

/** On every app page: when the person or the company changes, the phone forgets what it kept for the last one. */
export function DeviceGuard({ userId, orgId }: { userId: string; orgId: string }) {
  useEffect(() => void settleOwner(userId, orgId), [userId, orgId]);
  return null;
}
