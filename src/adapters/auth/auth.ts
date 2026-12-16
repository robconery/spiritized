import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { emailOTP } from "better-auth/plugins";
import { drizzle } from "drizzle-orm/d1";
import { signInCodeMail } from "../../core/auth/model";
import * as schema from "../../db/schema";
import { appEnv, appName, secret } from "../env";
import { mailer } from "../email/mailer";

/** Which sign-in buttons to show. A provider appears only when both of its keys are set. */
export function oauthProviders(): { github: boolean; google: boolean } {
  return {
    github: Boolean(secret("GITHUB_CLIENT_ID") && secret("GITHUB_CLIENT_SECRET")),
    google: Boolean(secret("GOOGLE_CLIENT_ID") && secret("GOOGLE_CLIENT_SECRET")),
  };
}

/**
 * Better Auth with email codes and optional GitHub and Google. Built per request
 * because Workers bindings arrive with the request.
 * Docs: https://www.better-auth.com/docs/plugins/email-otp
 */
export function createAuth() {
  const github = { clientId: secret("GITHUB_CLIENT_ID"), clientSecret: secret("GITHUB_CLIENT_SECRET") };
  const google = { clientId: secret("GOOGLE_CLIENT_ID"), clientSecret: secret("GOOGLE_CLIENT_SECRET") };
  return betterAuth({
    appName: appName(),
    secret: secret("BETTER_AUTH_SECRET"),
    baseURL: secret("BETTER_AUTH_URL"),
    database: drizzleAdapter(drizzle(appEnv.DB, { schema }), {
      provider: "sqlite",
      schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
    }),
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 300,
        allowedAttempts: 5,
        // The sign-in page asks for codes through our own server action (see
        // src/app/sign-in/actions.ts) so it can report a failed send. This hook
        // covers Better Auth's built-in endpoint if anything calls it directly.
        async sendVerificationOTP({ email, otp }) {
          if (!(await mailer().send(signInCodeMail(appName(), email, otp)))) throw new Error("Sign-in email was not sent");
        },
      }),
    ],
    socialProviders: {
      ...(github.clientId && github.clientSecret ? { github: { clientId: github.clientId, clientSecret: github.clientSecret } } : {}),
      ...(google.clientId && google.clientSecret ? { google: { clientId: google.clientId, clientSecret: google.clientSecret } } : {}),
    },
    account: { accountLinking: { enabled: true, trustedProviders: ["github", "google"] } },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    onAPIError: { errorURL: "/sign-in" },
  });
}
