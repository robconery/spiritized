import { createAuthClient } from "better-auth/react";
import { emailOTPClient } from "better-auth/client/plugins";

/** Browser side of Better Auth: verify codes, OAuth redirects, sign out. */
export const authClient = createAuthClient({ plugins: [emailOTPClient()] });
