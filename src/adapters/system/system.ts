import type { SecretGen } from "../../core/access/ports";
import type { Pause } from "../../core/connections/ports";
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

/** 32 random bytes, base64url. */
export class RandomSecrets implements SecretGen {
  next() {
    const b = crypto.getRandomValues(new Uint8Array(32));
    return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
}

export class TimerPause implements Pause {
  wait(ms: number) {
    return new Promise<void>((done) => setTimeout(done, ms));
  }
}
