/** Creates and stores a one-time code for an email and returns it. */
export interface CodeIssuer {
  issue(email: string): Promise<string>;
}

/** When the last code for this email was made, or null if there is none. */
export interface CodeThrottle {
  lastIssuedAt(email: string): Promise<Date | null>;
}
