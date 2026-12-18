import { desc, eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type { TourLog, Users } from "../../core/account/ports";
import type { TourSeen } from "../../core/account/queries";
import type { CodeThrottle } from "../../core/auth/ports";
import { tour, user, verification } from "../../db/schema";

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

/** Writes: remembers the first-run walkthrough is done (D-035). Finishing twice keeps the first time. */
export class D1TourLog implements TourLog {
  constructor(private readonly db: DrizzleD1Database) {}

  async finish(userId: string, at: Date) {
    await this.db.insert(tour).values({ userId, seenAt: at }).onConflictDoNothing();
  }
}

/** Reads: when someone finished the walkthrough. */
export class D1TourSeen implements TourSeen {
  constructor(private readonly db: DrizzleD1Database) {}

  async at(userId: string) {
    const [row] = await this.db.select({ at: tour.seenAt }).from(tour).where(eq(tour.userId, userId)).limit(1);
    return row?.at ?? null;
  }
}
