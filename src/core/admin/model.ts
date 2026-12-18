import { accessFor, type AccessState, type SubscriptionRecord } from "../billing/model";

/** Only the people in ADMIN_EMAILS may use the admin tools (D-039). */
export class NotAdmin extends Error {
  constructor() {
    super("That's for Proofline admins only.");
  }
}

/** An admin invite or change that doesn't make sense. */
export class InvalidAdminRequest extends Error {}

/** Who is acting in the admin tools. */
export type AdminActor = { email: string };

/** The trial lengths Rob can give in an invite. */
export const INVITE_TRIALS = [7, 14, 30, 60] as const;

/** An invitation Rob sends a distiller to sign up, free or with a longer trial. */
export type AdminInvite = {
  id: string;
  email: string;
  /** Free for good, like the design partner. */
  comped: boolean;
  trialDays: number;
  note: string | null;
  invitedBy: string;
  createdAt: Date;
  acceptedAt: Date | null;
  /** The company they set up, once they have. */
  orgId: string | null;
};

/** One real company as the admin overview sees it. */
export type CompanyRow = {
  orgId: string;
  name: string;
  createdAt: Date;
  ownerEmail: string;
  ownerName: string;
  members: number;
  comped: boolean;
  sub: SubscriptionRecord | null;
};

export type Overview = {
  /** Monthly revenue in cents from paying subscriptions (active or retrying a card). */
  mrrCents: number;
  /** What trials turn into if every one stays, in cents a month. */
  trialCents: number;
  counts: Record<AccessState, number>;
  /** Trials that end in the next 7 days, soonest first. */
  endingSoon: { orgId: string; name: string; trialEnd: Date }[];
};

const DAY = 86_400_000;

export function overview(rows: CompanyRow[], now: Date, priceCents: (planId: string) => number): Overview {
  const counts: Record<AccessState, number> = { sample: 0, comped: 0, trial: 0, active: 0, unpaid: 0, lapsed: 0 };
  let mrrCents = 0;
  let trialCents = 0;
  const endingSoon: Overview["endingSoon"] = [];
  for (const r of rows) {
    const a = accessFor({ sample: false, comped: r.comped }, r.sub, now);
    counts[a.state] += 1;
    if (a.state === "active" && r.sub) mrrCents += priceCents(r.sub.plan);
    if (a.state === "trial" && r.sub) {
      trialCents += priceCents(r.sub.plan);
      if (a.trialEnd && a.trialEnd.getTime() - now.getTime() <= 7 * DAY) endingSoon.push({ orgId: r.orgId, name: r.name, trialEnd: a.trialEnd });
    }
  }
  endingSoon.sort((x, y) => x.trialEnd.getTime() - y.trialEnd.getTime());
  return { mrrCents, trialCents, counts, endingSoon };
}

/** A tidy, lower-case email address, or a refusal. */
export function cleanEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new InvalidAdminRequest("That doesn't look like an email address.");
  return email;
}

/** The new end of a trial, `days` past its current end. Refuses silly numbers. */
export function extendedTrialEnd(current: Date, days: number, now: Date): Date {
  if (!Number.isInteger(days) || days < 1 || days > 90) throw new InvalidAdminRequest("Add between 1 and 90 days.");
  const from = current.getTime() > now.getTime() ? current : now;
  return new Date(from.getTime() + days * DAY);
}

/** The email a distiller gets when Rob invites them. Written in Rob's voice; he sends it from his own address. */
export function inviteMail(input: { to: string; appName: string; signUpUrl: string; comped: boolean; trialDays: number; note: string | null }) {
  const offer = input.comped
    ? `It's free for you, as one of the distilleries helping shape it.`
    : `You get ${input.trialDays} days free to try it with your own barrels and your own month.`;
  const subject = `Your invitation to ${input.appName}`;
  const lines = [
    "Aloha,",
    "",
    ...(input.note ? [input.note, ""] : []),
    `I'd like you to try ${input.appName}: your production, barrels and TTB reports in one place, with every number traced back to the work behind it. ${offer}`,
    "",
    `Sign up with this email address and set up your distillery: ${input.signUpUrl}`,
    "",
    "Rob",
  ];
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = [
    "<p>Aloha,</p>",
    ...(input.note ? [`<p>${esc(input.note)}</p>`] : []),
    `<p>I'd like you to try ${esc(input.appName)}: your production, barrels and TTB reports in one place, with every number traced back to the work behind it. ${esc(offer)}</p>`,
    `<p><a href="${esc(input.signUpUrl)}">Sign up with this email address</a> and set up your distillery.</p>`,
    "<p>Rob</p>",
  ].join("");
  return { to: input.to, subject, text: lines.join("\n"), html };
}
