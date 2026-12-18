/** When someone finished the first-run walkthrough, or null if they haven't yet (D-035). */
export interface TourSeen {
  at(userId: string): Promise<Date | null>;
}
