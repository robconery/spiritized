import { drizzle } from "drizzle-orm/d1";
import { createAuth, oauthProviders } from "./adapters/auth/auth";
import { D1BillingSummary, D1SubscriptionLookup, D1SubscriptionWriter } from "./adapters/d1/billing";
import { D1CodeThrottle, D1Users } from "./adapters/d1/users";
import { mailer } from "./adapters/email/mailer";
import { appEnv, appName, secret } from "./adapters/env";
import { verifyStripeSignature } from "./adapters/stripe/signature";
import { R2FileWriter, R2PublicFiles } from "./adapters/r2/files";
import { StripeGateway } from "./adapters/stripe/stripe-gateway";
import { ConsoleLogger, SystemClock } from "./adapters/system/system";
import { FREE_PLAN, PLANS } from "./billing/plans";
import { DeleteAccount, RemoveAvatar, RenameUser, SetAvatar } from "./core/account/commands";
import { RequestSignInCode } from "./core/auth/commands";
import { ApplyStripeEvent, OpenBillingPortal, StartCheckout } from "./core/billing/commands";

/** Plan id -> Stripe price id, for every plan whose price secret is set. */
function priceIds(): Record<string, string> {
  const ids: Record<string, string> = {};
  for (const plan of PLANS) {
    const id = "priceEnv" in plan ? secret(plan.priceEnv) : undefined;
    if (id) ids[plan.id] = id;
  }
  return ids;
}

/**
 * The composition root: the one place that picks adapters and hands them to the
 * core. Pages, actions and routes call wire() and use what it returns. Nothing
 * under src/app imports an adapter itself (`bun run arch` checks it).
 */
export function wire() {
  const db = drizzle(appEnv.DB);
  const stripeKey = secret("STRIPE_SECRET_KEY");
  const gateway = stripeKey ? new StripeGateway(stripeKey) : null;
  const lookup = new D1SubscriptionLookup(db);
  const subscriptions = new D1SubscriptionWriter(db);
  const users = new D1Users(db);
  const prices = priceIds();
  const log = new ConsoleLogger();
  const files = new R2FileWriter(appEnv.FILES);
  // Better Auth is built the first time something asks for it, so pages that only
  // need the app's name don't pay for it.
  let built: ReturnType<typeof createAuth> | undefined;
  const auth = () => (built ??= createAuth());

  return {
    appName: appName(),
    log,

    // Sign-in
    oauthProviders: oauthProviders(),
    /** Better Auth's own endpoints: code sign-in, OAuth callbacks, sessions, sign out. */
    authHandler: (request: Request) => auth().handler(request),
    /** Query: the signed-in user for these request headers, or null. */
    currentUser: async (headers: Headers) => (await auth().api.getSession({ headers }))?.user ?? null,
    requestSignInCode: new RequestSignInCode({
      issuer: { issue: (email) => auth().api.createVerificationOTP({ body: { email, type: "sign-in" } }) },
      throttle: new D1CodeThrottle(db),
      mailer: mailer(),
      clock: new SystemClock(),
      appName: appName(),
    }),

    // Billing
    billingReady: gateway !== null && Object.keys(prices).length > 0,
    /** True when the Stripe-Signature header matches the raw body. */
    verifyStripeSignature: (body: string, header: string | null) => verifyStripeSignature(body, header, secret("STRIPE_WEBHOOK_SECRET") ?? ""),
    billingSummary: new D1BillingSummary(db, FREE_PLAN.id),
    startCheckout: new StartCheckout({ lookup, subscriptions, gateway, priceIds: prices }),
    openBillingPortal: new OpenBillingPortal({ lookup, gateway }),
    applyStripeEvent: new ApplyStripeEvent({ lookup, subscriptions, priceIds: prices, freePlan: FREE_PLAN.id, log }),

    // Account
    renameUser: new RenameUser(users),
    setAvatar: new SetAvatar({ files, users, clock: new SystemClock() }),
    removeAvatar: new RemoveAvatar({ files, users }),
    deleteAccount: new DeleteAccount({ users, subscriptions: lookup, gateway, files }),

    // Files (R2). Everything under public/ is served at /files/<path>.
    publicFiles: new R2PublicFiles(appEnv.FILES),
  };
}
