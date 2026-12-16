import type { Clock, IdGen, Logger } from "../../core/shared/ports";

export class SystemClock implements Clock {
  now() {
    return new Date();
  }
}

export class RandomIds implements IdGen {
  next() {
    return crypto.randomUUID();
  }
}

/** Logs to the Worker's console, which Cloudflare keeps in the Workers logs. */
export class ConsoleLogger implements Logger {
  info(message: string, data?: Record<string, unknown>) {
    console.log(message, data ?? "");
  }
  warn(message: string, data?: Record<string, unknown>) {
    console.warn(message, data ?? "");
  }
  error(message: string, data?: Record<string, unknown>) {
    console.error(message, data ?? "");
  }
}
