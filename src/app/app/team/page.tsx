import { ActionForm, Submit } from "@/components/app/action-form";
import { Field, PageHead, dayYear } from "@/components/app/fields";
import { ROLES, type Role } from "@/core/tenancy/model";
import { wire } from "@/wiring";
import { requireMember } from "../../lib/company";
import { inviteAction, removeMemberAction } from "../actions";

export const metadata = { title: "Team" };

export default async function Team() {
  const m = await requireMember();
  const app = wire();
  const team = await app.teamList.forOrg(m.org.id);
  const waiting = team.invites.filter((i) => !i.acceptedAt);
  const manage = m.can("team");

  return (
    <div>
      <PageHead title="Team" sub={`Everyone who signs in to ${m.org.name}, and what each role can do.`} />
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <section aria-labelledby="people" className="overflow-hidden rounded-[14px] bg-card shadow-lift">
            <h2 id="people" className="border-b border-line px-5 py-3.5 font-serif text-lg font-semibold">
              People
            </h2>
            <ul>
              {team.members.map((p) => (
                <li key={p.userId} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-5 py-3 first:border-t-0">
                  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-sunk-2 text-sm font-semibold text-ink-2">
                    {(p.name || p.email).slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate font-medium">
                      {p.name || p.email}
                      {p.userId === m.user.id && <span className="ml-2 text-xs font-normal text-ink-3">you</span>}
                    </b>
                    <span className="block truncate text-xs text-ink-3">
                      {p.email} · since {dayYear(p.since)}
                    </span>
                  </span>
                  <span className="rounded-full bg-sunk px-2.5 py-0.5 text-xs font-medium text-ink-2">{ROLES[p.role].name}</span>
                  {manage && p.userId !== m.org.ownerId && p.userId !== m.user.id && (
                    <ActionForm action={removeMemberAction} keep>
                      <input type="hidden" name="userId" value={p.userId} />
                      <Submit className="btn-ghost min-h-10 px-3 text-sm text-bad" pendingText="Removing…">
                        Remove
                      </Submit>
                    </ActionForm>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {waiting.length > 0 && (
            <section aria-labelledby="inv" className="rounded-[14px] bg-card p-5 shadow-lift">
              <h2 id="inv" className="font-serif text-lg font-semibold">Invited, not signed in yet</h2>
              <ul className="mt-2 divide-y divide-line">
                {waiting.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <span className="truncate">{i.email}</span>
                    <span className="text-xs text-ink-3">
                      {ROLES[i.role].name} · invited by {i.invitedBy} {dayYear(i.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="roles" className="grid gap-3 sm:grid-cols-3">
            <h2 id="roles" className="sr-only">Roles</h2>
            {(Object.keys(ROLES) as Role[]).map((r) => (
              <div key={r} className="rounded-[14px] bg-sunk p-4">
                <p className="font-semibold">{ROLES[r].name}</p>
                <p className="mt-1 text-sm text-ink-2">{ROLES[r].does}</p>
              </div>
            ))}
          </section>
        </div>

        {manage ? (
          <section aria-labelledby="add" className="rounded-[14px] bg-card p-5 shadow-lift">
            <h2 id="add" className="font-serif text-lg font-semibold">Invite someone</h2>
            <ActionForm action={inviteAction} className="mt-3 space-y-3">
              <Field label="Their email">
                <input name="email" type="email" required className="field" autoComplete="off" />
              </Field>
              <Field label="Role">
                <select name="role" defaultValue="staff" className="field">
                  {(Object.keys(ROLES) as Role[]).map((r) => (
                    <option key={r} value={r}>
                      {ROLES[r].name}
                    </option>
                  ))}
                </select>
              </Field>
              <Submit className="btn-primary w-full">Invite</Submit>
            </ActionForm>
            <p className="mt-4 text-xs text-ink-3">
              Send them <span className="num text-ink-2">{app.appUrl.replace(/^https?:\/\//, "")}/sign-in</span>. They sign in with that email, by Google or a code, and land in {m.org.name}.
            </p>
          </section>
        ) : (
          <p className="rounded-[14px] bg-sunk p-5 text-sm text-ink-2">Only an owner can invite or remove people.</p>
        )}
      </div>
    </div>
  );
}
