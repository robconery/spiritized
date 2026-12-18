import Link from "next/link";
import { redirect } from "next/navigation";
import { knownClient } from "@/core/oauth/model";
import { ROLES } from "@/core/tenancy/model";
import { wire } from "@/wiring";
import { getUser, origin } from "../../lib/session";
import { allowAction, denyAction } from "./actions";

export const metadata = { title: "Connect an assistant" };

type Q = Record<string, string | undefined>;

export default async function Authorize({ searchParams }: { searchParams: Promise<Q> }) {
  const q = await searchParams;
  const user = await getUser();
  const here = `/oauth/authorize?${new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => typeof e[1] === "string")).toString()}`;
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(here)}`);
  const app = wire();
  const client = q.client_id ? await app.clientLookup.byId(q.client_id) : null;
  const uri = q.redirect_uri ?? "";

  if (!client || !client.redirectUris.includes(uri)) {
    return <Problem title="This connection link doesn't work">The app that sent you here isn't registered, or sent you with a return address it didn&apos;t register. Start the connection again from the app.</Problem>;
  }
  if (q.response_type !== "code" || q.code_challenge_method !== "S256" || !q.code_challenge) {
    const u = new URL(uri);
    u.searchParams.set("error", "invalid_request");
    u.searchParams.set("error_description", "Use response_type=code with PKCE S256.");
    if (q.state) u.searchParams.set("state", q.state);
    redirect(u.toString());
  }

  const companies = await app.myCompanies.forUser(user.id);
  const name = knownClient(client);
  if (!companies.length) {
    return (
      <Problem title={`Set up a distillery before connecting ${name}`}>
        <Link href="/welcome" className="font-medium text-accent">Create your company or open the sample</Link>, then start the connection again.
      </Problem>
    );
  }
  const returnHost = new URL(uri).host;
  const issuer = await origin();

  return (
    <main className="grid min-h-dvh place-items-center px-5 py-12">
      <div className="w-full max-w-md">
        <p className="mb-6 text-center font-semibold tracking-tight">{app.appName}</p>
        <div className="card p-6 sm:p-8">
          <h1 className="font-serif text-2xl leading-tight font-semibold tracking-[-0.01em]">
            Connect {name} to {app.appName}
          </h1>
          <p className="mt-2 text-sm text-ink-2">
            {name} will work as you, <b className="font-medium text-ink">{user.name || user.email}</b>, with the role you have in the company you pick.
          </p>

          <form action={allowAction} className="mt-6">
            {(["client_id", "redirect_uri", "code_challenge", "code_challenge_method", "state"] as const).map((k) => (
              <input key={k} type="hidden" name={k} value={q[k] ?? ""} />
            ))}
            <input type="hidden" name="issuer" value={issuer} />
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium text-ink-2">Company</legend>
              <div className="space-y-2">
                {companies.map((c, n) => (
                  <label key={c.org.id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[10px] bg-sunk px-4 py-2.5 has-[:checked]:bg-sunk-2 has-[:checked]:ring-2 has-[:checked]:ring-accent/40">
                    <input type="radio" name="orgId" value={c.org.id} defaultChecked={n === 0} className="size-4 accent-[var(--color-accent)]" />
                    <span className="min-w-0 flex-1">
                      <b className="block truncate text-sm font-semibold">{c.org.name}</b>
                      <span className="text-xs text-ink-3">{ROLES[c.role].name}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <ul className="mt-5 space-y-1.5 text-sm text-ink-2">
              <li>It can read what&apos;s in every tank and barrel, the ledger, reports and invoices.</li>
              <li>It can log work, approve drafts and write invoices if your role allows it.</li>
              <li>It can&apos;t file with TTB, pay anything or send email.</li>
            </ul>

            <button className="btn-primary mt-6 w-full">Allow {name}</button>
          </form>
          <form action={denyAction} className="mt-2">
            <input type="hidden" name="client_id" value={client.id} />
            <input type="hidden" name="redirect_uri" value={uri} />
            <input type="hidden" name="state" value={q.state ?? ""} />
            <button className="btn-ghost w-full">Cancel</button>
          </form>
          <p className="mt-4 text-center text-xs text-ink-3">
            You&apos;ll go back to <span className="num">{returnHost}</span>. Disconnect any time under Connect in {app.appName}.
          </p>
        </div>
      </div>
    </main>
  );
}

function Problem({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center px-5 py-12">
      <div className="card w-full max-w-md p-6 sm:p-8">
        <h1 className="font-serif text-xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-ink-2">{children}</p>
      </div>
    </main>
  );
}
