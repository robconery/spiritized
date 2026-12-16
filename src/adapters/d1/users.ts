import { desc, eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type { Users } from "../../core/account/ports";
import type { CodeThrottle } from "../../core/auth/ports";
import { user, verification } from "../../db/schema";

export class D1Users implements Users {
  constructor(private readonly db: DrizzleD1Database) {}

  async rename(userId: string, name: string) {
    await this.db.update(user).set({ name, updatedAt: new Date() }).where(eq(user.id, userId));
  }

  async setImage(userId: string, url: string | null) {
    await this.db.update(user).set({ image: url, updatedAt: new Date() }).where(eq(user.id, userId));
  }

  async delete(userId: string) {
    await this.db.delete(user).where(eq(user.id, userId));
  }
}

/** Reads when the last sign-in code went out, from Better Auth's verification table. */
export class D1CodeThrottle implements CodeThrottle {
  constructor(private readonly db: DrizzleD1Database) {}

  async lastIssuedAt(email: string) {
    const [row] = await this.db
      .select({ at: verification.createdAt })
      .from(verification)
      .where(eq(verification.identifier, `sign-in-otp-${email}`))
      .orderBy(desc(verification.createdAt))
      .limit(1);
    return row?.at ?? null;
  }
}
