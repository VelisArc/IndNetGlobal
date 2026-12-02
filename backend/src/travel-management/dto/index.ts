export interface TravelRequestSummary {
  total: number;
  draft: number;
  submitted: number;
  approved: number;
  rejected: number;
  cancelled: number;
  completed: number;
  total_budget: number;
  pending_approval: number;
}

export interface TravelExpenseClaimSummary {
  total: number;
  draft: number;
  submitted: number;
  under_review: number;
  approved: number;
  reimbursed: number;
  rejected: number;
  cancelled: number;
  total_amount: number;
  reimbursed_amount: number;
  pending_review: number;
}
