import type { Clock, Mailer } from "../shared/ports";
import { normalizeEmail, secondsToWait, signInCodeMail, SignInCodeRefused } from "./model";
import type { CodeIssuer, CodeThrottle } from "./ports";

/**
 * Issues a sign-in code and emails it. Resolves with the address the code went to,
 * and only when the mailer accepted the email, so the screen never claims a code
 * was sent when it was not. Anything else throws SignInCodeRefused.
 */
export class RequestSignInCode {
  constructor(private readonly d: { issuer: CodeIssuer; throttle: CodeThrottle; mailer: Mailer; clock: Clock; appName: string }) {}

  async execute(input: { email: string }): Promise<string> {
    const email = normalizeEmail(input.email);
    if (!email) throw new SignInCodeRefused("That doesn't look like an email address.");

    const wait = secondsToWait(await this.d.throttle.lastIssuedAt(email), this.d.clock.now());
    if (wait > 0) throw new SignInCodeRefused(`We just sent a code. Ask again in ${wait} seconds.`);

    let code: string;
    try {
      code = await this.d.issuer.issue(email);
    } catch {
      throw new SignInCodeRefused("We couldn't make a code just now. Try again in a minute.");
    }

    const sent = await this.d.mailer.send(signInCodeMail(this.d.appName, email, code));
    if (!sent) throw new SignInCodeRefused("We couldn't send the email. Check the address and try again.");
    return email;
  }
}
