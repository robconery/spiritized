import type { Cancellation, SubscriptionLookup } from "../billing/ports";
import { publicKey, publicUrl, sniffImage } from "../files/model";
import type { FileWriter } from "../files/ports";
import type { Clock } from "../shared/ports";
import { avatarPath, cleanName, InvalidAvatar, InvalidName, MAX_AVATAR_BYTES } from "./model";
import type { TourLog, Users } from "./ports";

/** Saves a tidy display name. Throws InvalidName when there is nothing usable in it. */
export class RenameUser {
  constructor(private readonly users: Users) {}

  async execute(input: { userId: string; name: string }): Promise<void> {
    const name = cleanName(input.name);
    if (!name) throw new InvalidName();
    await this.users.rename(input.userId, name);
  }
}

/** Stores a profile picture and points the user at it. Throws InvalidAvatar for anything that is not a small image. */
export class SetAvatar {
  constructor(private readonly d: { files: FileWriter; users: Users; clock: Clock }) {}

  async execute(input: { userId: string; body: ArrayBuffer }): Promise<void> {
    if (input.body.byteLength > MAX_AVATAR_BYTES) throw new InvalidAvatar("That picture is over 2 MB. Pick a smaller one.");
    const contentType = sniffImage(input.body);
    const key = publicKey(avatarPath(input.userId));
    if (!contentType || !key) throw new InvalidAvatar("Use a PNG, JPEG, WebP or GIF picture.");
    await this.d.files.put({ key, body: input.body, contentType });
    await this.d.users.setImage(input.userId, publicUrl(avatarPath(input.userId), this.d.clock.now().getTime()));
  }
}

/** Takes a profile picture away again. */
export class RemoveAvatar {
  constructor(private readonly d: { files: FileWriter; users: Users }) {}

  async execute(input: { userId: string }): Promise<void> {
    const key = publicKey(avatarPath(input.userId));
    if (key) await this.d.files.remove(key);
    await this.d.users.setImage(input.userId, null);
  }
}

/**
 * Deletes an account. Every live Stripe subscription this person entered a card for
 * is cancelled first, so nobody is billed through an account that no longer exists.
 * Their picture goes too.
 */
export class DeleteAccount {
  constructor(private readonly d: { users: Users; subscriptions: SubscriptionLookup; gateway: Cancellation | null; files: FileWriter }) {}

  async execute(input: { userId: string }): Promise<void> {
    for (const record of await this.d.subscriptions.paidBy(input.userId)) {
      if (record.status !== "canceled" && record.stripeSubscriptionId && this.d.gateway) await this.d.gateway.cancelNow(record.stripeSubscriptionId);
    }
    const picture = publicKey(avatarPath(input.userId));
    if (picture) await this.d.files.remove(picture);
    await this.d.users.delete(input.userId);
  }
}

/** Marks the first-run walkthrough done for this person, so it doesn't open by itself again (D-035). */
export class FinishTour {
  constructor(private readonly d: { tours: TourLog; clock: Clock }) {}

  async execute(input: { userId: string }): Promise<void> {
    await this.d.tours.finish(input.userId, this.d.clock.now());
  }
}
