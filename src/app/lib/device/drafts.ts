import type { Field } from "@/core/floor/model/entries";
import { drop, put, readOne } from "./db";

/** Half-typed floor forms, kept on the phone per person, company and form. */
export const draftKey = (userId: string, orgId: string, kind: string) => `${userId}|${orgId}|${kind}`;

export const loadDraft = async (key: string) => (await readOne("drafts", key).catch(() => undefined))?.fields ?? null;
export const saveDraft = (key: string, fields: Field[]) => put("drafts", { key, fields }).catch(() => {});
export const dropDraft = (key: string) => drop("drafts", [key]).catch(() => {});
