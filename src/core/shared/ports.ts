/** One email. `text` is the plain version for clients that do not show HTML. */
export type Mail = { to: string; subject: string; html: string; text: string };

/** Sends email. Resolves true only when the provider accepted the message. */
export interface Mailer {
  send(mail: Mail): Promise<boolean>;
}

/** The current time. Commands ask for it so specs can fix the clock. */
export interface Clock {
  now(): Date;
}

/** New ids, made before the write so the caller can use them straight away. */
export interface IdGen {
  next(): string;
}

/** Where commands report what happened. Never pass secrets or personal data. */
export interface Logger {
  info(message: string, data?: Record<string, unknown>): void;
  warn(message: string, data?: Record<string, unknown>): void;
  error(message: string, data?: Record<string, unknown>): void;
}
