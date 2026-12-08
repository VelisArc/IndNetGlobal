import { APIClient } from './client';

export interface PayrollRun {
  id: string;
  runCode: string;
  name: string;
  periodStart: string;
  periodEnd: string;
  payFrequency: 'monthly' | 'semi_monthly' | 'weekly' | 'biweekly';
  status: 'draft' | 'calculating' | 'review' | 'approved' | 'processed' | 'paid' | 'cancelled';
  currency: string;
  employeeCount: number;
  grossTotal: number;
  deductionTotal: number;
  netTotal: number;
  employerPfTotal: number;
  approvedBy: string | null;
  approvedAt: string | null;
  processedAt: string | null;
  paidAt: string | null;
  archived: boolean;
  metadata: Record<string, any>;
  createdAt: string;
  updatedAt: string;
  createdById: string | null;
  updatedById: string | null;
}

export interface PayrollPayslip {
  id: string;
  runId: string;
  payslipCode: string;
  employeeId: string;
  employeeName: string;
  department: string | null;
  designation: string | null;
  basic: number;
  allowances: Record<string, number>;
  grossPay: number;
  pfEmployee: number;
  pfEmployer: number;
  professionalTax: number;
  incomeTax: number;
  otherDeductions: Record<string, number>;
  otherDeductionsTotal: number;
  netPay: number;
  taxBreakdown: Record<string, any>;
  status: 'draft' | 'approved' | 'paid' | 'reversed';
  paymentRef: string | null;
  paymentDate: string | null;
  remarks: string | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  updatedById: string | null;
}

export interface PayrollAdjustment {
  id: string;
  runId: string;
  employeeId: string;
  type: 'earning' | 'deduction';
  category: string;
  amount: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'applied';
  appliedBy: string | null;
  appliedAt: string | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  updatedById: string | null;
}

export interface PayrollTaxSlab {
  id: string;
  financialYear: string;
  slabConfig: Array<{ from: number; to: number | null; rate: number }>;
  standardDeduction: number;
  cessRate: number;
  effectiveFrom: string;
  active: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  updatedById: string | null;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
}

export interface CreatePayrollRunDto {
  name: string;
  periodStart: string;
  periodEnd: string;
  payFrequency: 'monthly' | 'semi_monthly' | 'weekly' | 'biweekly';
  currency?: string;
}

export interface UpdatePayrollRunDto {
  name?: string;
  periodStart?: string;
  periodEnd?: string;
  payFrequency?: 'monthly' | 'semi_monthly' | 'weekly' | 'biweekly';
  currency?: string;
}

export interface ListPayrollRunsDto {
  status?: string;
  payFrequency?: string;
  search?: string;
  archived?: boolean;
  page?: number;
  limit?: number;
}

export interface GeneratePayslipsDto {
  employees: Array<{
    employeeId: string;
    employeeName: string;
    department?: string;
    designation?: string;
    basic: number;
    allowances?: Record<string, number>;
    otherDeductions?: Record<string, number>;
  }>;
}

export interface ListPayslipsDto {
  runId?: string;
  employeeId?: string;
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface MarkRunPaidDto {
  paymentDate?: string;
  paymentRef?: string;
}

export interface CreatePayrollAdjustmentDto {
  runId: string;
  employeeId: string;
  type: 'earning' | 'deduction';
  category: string;
  amount: number;
  reason?: string;
}

export interface ListPayrollAdjustmentsDto {
  status?: string;
  type?: string;
  employeeId?: string;
  page?: number;
  limit?: number;
}

export interface CreateTaxSlabDto {
  financialYear: string;
  slabConfig: Array<{ from: number; to: number | null; rate: number }>;
  standardDeduction?: number;
  cessRate?: number;
  effectiveFrom: string;
  active?: boolean;
}

export interface UpdateTaxSlabDto {
  financialYear?: string;
  slabConfig?: Array<{ from: number; to: number | null; rate: number }>;
  standardDeduction?: number;
  cessRate?: number;
  effectiveFrom?: string;
  active?: boolean;
}

export interface PayrollSummary {
  totalRuns: number;
  draftRuns: number;
  calculatingRuns: number;
  reviewRuns: number;
  approvedRuns: number;
  processedRuns: number;
  paidRuns: number;
  cancelledRuns: number;
  totalEmployeesProcessed: number;
  grossTotal: number;
  deductionTotal: number;
  netTotal: number;
  employerPfTotal: number;
  paidAmount: number;
  pendingAdjustments: number;
  activeTaxSlabs: number;
  runsByStatus: Record<string, number>;
  runsByFrequency: Record<string, number>;
  recentRuns: PayrollRun[];
}

export interface RunComparison {
  runId: string;
  runCode: string;
  name: string;
  periodStart: string;
  periodEnd: string;
  status: string;
  employeeCount: number;
  grossTotal: number;
  deductionTotal: number;
  netTotal: number;
  grossVariance: number;
  netVariance: number;
}

export interface EmployeePayslipHistory {
  payslipId: string;
  runId: string;
  runCode: string;
  runName: string;
  periodStart: string;
  periodEnd: string;
  runStatus: string;
  grossPay: number;
  pfEmployee: number;
  professionalTax: number;
  incomeTax: number;
  netPay: number;
  payslipStatus: string;
  paymentRef: string | null;
  paymentDate: string | null;
}

export class PayrollAPI {
  constructor(private client: APIClient) {}

  // Payroll Runs
  async getRuns(params?: ListPayrollRunsDto): Promise<PaginatedResponse<PayrollRun>> {
    const searchParams = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          searchParams.append(key, String(value));
        }
      });
    }
    return this.client.get(`/payroll-management/runs?${searchParams.toString()}`);
  }

  async getRun(runId: string): Promise<PayrollRun> {
    return this.client.get(`/payroll-management/runs/${runId}`);
  }

  async createRun(data: CreatePayrollRunDto): Promise<PayrollRun> {
    return this.client.post('/payroll-management/runs', data);
  }

  async updateRun(runId: string, data: UpdatePayrollRunDto): Promise<PayrollRun> {
    return this.client.put(`/payroll-management/runs/${runId}`, data);
  }

  async archiveRun(runId: string): Promise<void> {
    await this.client.delete(`/payroll-management/runs/${runId}`);
  }

  async calculateRun(runId: string): Promise<PayrollRun> {
    return this.client.post(`/payroll-management/runs/${runId}/calculate`);
  }

  async reviewRun(runId: string): Promise<PayrollRun> {
    return this.client.post(`/payroll-management/runs/${runId}/review`);
  }

  async approveRun(runId: string): Promise<PayrollRun> {
    return this.client.post(`/payroll-management/runs/${runId}/approve`);
  }

  async processRun(runId: string): Promise<PayrollRun> {
    return this.client.post(`/payroll-management/runs/${runId}/process`);
  }

  async markRunPaid(runId: string, data: MarkRunPaidDto): Promise<PayrollRun> {
    return this.client.post(`/payroll-management/runs/${runId}/mark-paid`, data);
  }

  async cancelRun(runId: string, reason?: string): Promise<PayrollRun> {
    return this.client.post(`/payroll-management/runs/${runId}/cancel`, { reason });
  }

  // Payslips
  async generatePayslips(runId: string, data: GeneratePayslipsDto): Promise<PayrollPayslip[]> {
    return this.client.post(`/payroll-management/runs/${runId}/generate-payslips`, data);
  }

  async getPayslips(params?: ListPayslipsDto): Promise<PaginatedResponse<PayrollPayslip>> {
    const searchParams = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          searchParams.append(key, String(value));
        }
      });
    }
    return this.client.get(`/payroll-management/payslips?${searchParams.toString()}`);
  }

  async getPayslip(payslipId: string): Promise<PayrollPayslip> {
    return this.client.get(`/payroll-management/payslips/${payslipId}`);
  }

  async reversePayslip(payslipId: string): Promise<PayrollPayslip> {
    return this.client.post(`/payroll-management/payslips/${payslipId}/reverse`);
  }

  // Adjustments
  async createAdjustment(runId: string, data: CreatePayrollAdjustmentDto): Promise<PayrollAdjustment> {
    return this.client.post(`/payroll-management/runs/${runId}/adjustments`, data);
  }

  async getAdjustments(runId?: string, params?: ListPayrollAdjustmentsDto): Promise<PaginatedResponse<PayrollAdjustment>> {
    const searchParams = new URLSearchParams();
    if (runId) searchParams.append('runId', runId);
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          searchParams.append(key, String(value));
        }
      });
    }
    return this.client.get(`/payroll-management/adjustments?${searchParams.toString()}`);
  }

  async approveAdjustment(adjustmentId: string): Promise<PayrollAdjustment> {
    return this.client.post(`/payroll-management/adjustments/${adjustmentId}/approve`);
  }

  async rejectAdjustment(adjustmentId: string): Promise<PayrollAdjustment> {
    return this.client.post(`/payroll-management/adjustments/${adjustmentId}/reject`);
  }

  async applyAdjustment(adjustmentId: string): Promise<PayrollAdjustment> {
    return this.client.post(`/payroll-management/adjustments/${adjustmentId}/apply`);
  }

  // Tax Slabs
  async createTaxSlab(data: CreateTaxSlabDto): Promise<PayrollTaxSlab> {
    return this.client.post('/payroll-management/tax-slabs', data);
  }

  async getTaxSlabs(): Promise<PayrollTaxSlab[]> {
    return this.client.get('/payroll-management/tax-slabs');
  }

  async updateTaxSlab(slabId: string, data: UpdateTaxSlabDto): Promise<PayrollTaxSlab> {
    return this.client.put(`/payroll-management/tax-slabs/${slabId}`, data);
  }

  // Summary & Reporting
  async getSummary(): Promise<PayrollSummary> {
    return this.client.get('/payroll-management/summary');
  }

  async compareRuns(from?: string, to?: string): Promise<RunComparison[]> {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    return this.client.get(`/payroll-management/runs/compare?${params.toString()}`);
  }

  async getEmployeeHistory(employeeId: string): Promise<EmployeePayslipHistory[]> {
    return this.client.get(`/payroll-management/employees/${employeeId}/history`);
  }
}

let payrollAPIInstance: PayrollAPI | null = null;

export function getPayrollAPI(baseURL: string): PayrollAPI {
  if (!payrollAPIInstance) {
    const client = new APIClient({ baseURL });
    payrollAPIInstance = new PayrollAPI(client);
  }
  return payrollAPIInstance;
}

export const payrollAPI = getPayrollAPI(
  typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'
);