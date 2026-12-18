import { notFound } from "next/navigation";
import { wire } from "@/wiring";
import { requireUser } from "./session";

/** The signed-in admin (an address in ADMIN_EMAILS). Anyone else gets a plain 404, so the page doesn't show it exists. */
export async function requireAdmin() {
  const user = await requireUser();
  if (!wire().isAdminEmail(user.email)) notFound();
  return user;
}
