/** What the account page and app header show about a distillery's plan. */
export type BillingView = {
  planId: string;
  status: string;
  renewsAt: Date | null;
  /** When the free trial ends; null outside a trial. */
  trialEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  canManage: boolean;
};

export interface BillingSummary {
  forOrg(orgId: string): Promise<BillingView>;
}
