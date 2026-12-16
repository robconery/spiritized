export const MAX_NAME = 80;

/** A display name was empty or too long. The message is written for the person at the form. */
export class InvalidName extends Error {
  constructor() {
    super(`Use 1 to ${MAX_NAME} characters.`);
  }
}

/** Trims a display name. Null when it is empty or too long. */
export function cleanName(raw: string): string | null {
  const name = raw.trim().replace(/\s+/g, " ");
  return name.length > 0 && name.length <= MAX_NAME ? name : null;
}

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

/** A picture was not an image we accept, or was too big. The message is written for the person at the form. */
export class InvalidAvatar extends Error {}

/** Where a user's picture lives under /files. One per user, so a new one replaces the old. */
export const avatarPath = (userId: string) => `avatars/${userId}`;
