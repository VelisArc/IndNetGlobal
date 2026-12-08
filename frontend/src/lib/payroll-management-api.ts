import { api } from './api';

/* ============================================================
   Payroll Management API
   ============================================================ */

export type PayrollRunStatus =
  | 'draft' | 'calculating' | 'review' | 'approved'
  | 'processed' | 'paid' | 'cancelled';

export type PayFrequency = 'weekly' | 'biweekly' | 'semi_monthly' | 'monthly';

export interface PayrollRun {
  id: string;
  runCode: string;
  name: string;
  periodStart?: string;
  periodEnd?: string;
  payFrequency: PayFrequency;
  status: PayrollRunStatus;
  employeeCount: number;
  grossTotal: number;
  deductionTotal: number;
  netTotal: number;
  employerContributionTotal: number;
  currency: string;
  approvedBy?: string;
  approvedAt?: string;
  processedAt?: string;
  paidAt?: string;
  archived: boolean;
  createdAt: string;
}

export interface PayrollRunListResponse {
  data: PayrollRun[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PayrollPayslip {
  id: string;
  runId: string;
  employeeId: string;
  employeeName: string;
  department?: string;
  designation?: string;
  basicPay: number;
  allowances?: Record<string, number>;
  grossPay: number;
  pfEmployee: number;
  pfEmployer: number;
  professionalTax: number;
  incomeTax: number;
  otherDeductions?: Record<string, number>;
  totalDeductions: number;
  netPay: number;
  status: string;
  paymentReference?: string;
  paymentDate?: string;
}

export interface PayrollAdjustment {
  id: string;
  runId: string;
  employeeId: string;
  employeeName?: string;
  type: 'earning' | 'deduction';
  category: string;
  amount: number;
  reason?: string;
  status: string;
  appliedAt?: string;
  createdAt: string;
}

export interface PayrollTaxSlab {
  id: string;
  financialYear: string;
  slabs?: Array<{ upTo: number | null; rate: number }>;
  standardDeduction: number;
  cessRate: number;
  effectiveFrom?: string;
  active: boolean;
}

export interface PayrollSummary {
  totalRuns: number;
  byStatus: Record<string, number>;
  totalPayslips: number;
  totalEmployees: number;
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  totalEmployerPf: number;
  paidPayslips: number;
  pendingAdjustments: number;
}

export interface PayrollEmployeeInput {
  employeeId: string;
  employeeName: string;
  department?: string;
  designation?: string;
  basic?: number;
  allowances?: Record<string, number>;
  otherDeductions?: Record<string, number>;
}

export const payrollApi = {
  listRuns(params?: { search?: string; status?: string; payFrequency?: string; page?: number; limit?: number }) {
    return api.get<PayrollRunListResponse>('/private/payroll-management/runs', { params });
  },
  createRun(body: {
    name: string;
    periodStart?: string;
    periodEnd?: string;
    payFrequency?: PayFrequency;
    currency?: string;
  }) {
    return api.post<PayrollRun>('/private/payroll-management/runs', body);
  },
  getRun(id: string) {
    return api.get<PayrollRun & { payslips: PayrollPayslip[]; adjustments: PayrollAdjustment[] }>(
      `/private/payroll-management/runs/${id}`,
    );
  },
  updateRun(id: string, body: { name?: string; periodStart?: string; periodEnd?: string }) {
    return api.patch<PayrollRun>(`/private/payroll-management/runs/${id}`, body);
  },
  archiveRun(id: string) {
    return api.delete(`/private/payroll-management/runs/${id}`);
  },
  transitionRun(id: string, status: PayrollRunStatus) {
    return api.post<PayrollRun>(`/private/payroll-management/runs/${id}/status`, { status });
  },
  generatePayslips(id: string, employees: PayrollEmployeeInput[]) {
    return api.post<PayrollPayslip[]>(`/private/payroll-management/runs/${id}/generate`, { employees });
  },
  listPayslips(id: string) {
    return api.get<{ data: PayrollPayslip[]; total: number }>(
      `/private/payroll-management/runs/${id}/payslips`,
    );
  },
  markPaid(id: string, paymentReference?: string) {
    return api.post<PayrollRun>(`/private/payroll-management/runs/${id}/mark-paid`, { paymentReference });
  },
  reversePayslip(payslipId: string) {
    return api.post<PayrollPayslip>(`/private/payroll-management/payslips/${payslipId}/reverse`, {});
  },
  employeeHistory(employeeId: string) {
    return api.get<{ data: PayrollPayslip[]; total: number }>(
      `/private/payroll-management/employees/${employeeId}/history`,
    );
  },
  createAdjustment(runId: string, body: {
    employeeId: string;
    employeeName?: string;
    type: 'earning' | 'deduction';
    category: string;
    amount: number;
    reason?: string;
  }) {
    return api.post<PayrollAdjustment>(`/private/payroll-management/runs/${runId}/adjustments`, body);
  },
  listAdjustments(runId?: string) {
    return api.get<{ data: PayrollAdjustment[]; total: number }>(
      '/private/payroll-management/adjustments',
      { params: { runId } },
    );
  },
  approveAdjustment(adjustmentId: string) {
    return api.post<PayrollAdjustment>(`/private/payroll-management/adjustments/${adjustmentId}/approve`, {});
  },
  rejectAdjustment(adjustmentId: string) {
    return api.post<PayrollAdjustment>(`/private/payroll-management/adjustments/${adjustmentId}/reject`, {});
  },
  createTaxSlab(body: {
    financialYear: string;
    slabs?: Array<{ upTo: number | null; rate: number }>;
    standardDeduction?: number;
    cessRate?: number;
  }) {
    return api.post<PayrollTaxSlab>('/private/payroll-management/tax-slabs', body);
  },
  listTaxSlabs() {
    return api.get<{ data: PayrollTaxSlab[]; total: number }>('/private/payroll-management/tax-slabs');
  },
  updateTaxSlab(id: string, body: Partial<PayrollTaxSlab>) {
    return api.patch<PayrollTaxSlab>(`/private/payroll-management/tax-slabs/${id}`, body);
  },
  getSummary() {
    return api.get<PayrollSummary>('/private/payroll-management/summary');
  },
};
