export interface Users {
  rename(userId: string, name: string): Promise<void>;
  /** Sets the address of their picture, or clears it with null. */
  setImage(userId: string, url: string | null): Promise<void>;
  /** Removes the user and, by cascade, their sessions, logins and subscription row. */
  delete(userId: string): Promise<void>;
}
