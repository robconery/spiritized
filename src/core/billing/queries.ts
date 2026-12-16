/** What the account page and dashboard show about someone's plan. */
export type BillingView = {
  planId: string;
  status: string;
  renewsAt: Date | null;
  cancelAtPeriodEnd: boolean;
  canManage: boolean;
};

export interface BillingSummary {
  forUser(userId: string): Promise<BillingView>;
}
