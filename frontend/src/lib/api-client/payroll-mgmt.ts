/**
 * Payroll Management API Client
 *
 * Mirrors backend/src/payroll-management
 * (controller base: api/v1/private/payroll-management).
 * Operational entities/DTOs are camelCase as defined in the module's
 * dto/payroll-operations.dto.ts and entities.
 *
 * NOTE: The controller only exposes runs, payslips, adjustments, tax-slabs
 * and summary. Legacy `Payroll`/`PayrollComponent`/`EmployeePayrollProfile`
 * types are retained (matching the backend entities) purely to satisfy the
 * api-client barrel's public export surface; they have no routes here.
 */

import { APIClient } from './client';
import { API_BASE_URL } from '../api';

/* ------------------------------------------------------------------ enums */

export type PayFrequency = 'weekly' | 'biweekly' | 'semi_monthly' | 'monthly';

export type PayrollRunStatus =
  | 'draft'
  | 'calculating'
  | 'review'
  | 'approved'
  | 'processed'
  | 'paid'
  | 'cancelled';

export type PayslipStatus = 'draft' | 'approved' | 'paid' | 'reversed';

export type AdjustmentType = 'earning' | 'deduction';

export type AdjustmentStatus = 'pending' | 'approved' | 'rejected' | 'applied';

/* -------------------------------------------------------------- entities */

export interface PayrollRun {
  id: string;
  organizationId: string;
  createdById: string | null;
  runCode: string;
  name: string;
  periodStart: string | null;
  periodEnd: string | null;
  payFrequency: PayFrequency;
  status: PayrollRunStatus;
  employeeCount: number;
  grossTotal: number;
  deductionTotal: number;
  netTotal: number;
  employerContributionTotal: number;
  currency: string;
  approvedBy: string | null;
  approvedAt: string | null;
  payrollId: string | null;
  processedAt: string | null;
  paidAt: string | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PayrollPayslip {
  id: string;
  organizationId: string;
  runId: string;
  employeeId: string;
  employeeName: string;
  department: string | null;
  designation: string | null;
  basicPay: number;
  allowances: Record<string, number> | null;
  grossPay: number;
  pfEmployee: number;
  pfEmployer: number;
  professionalTax: number;
  incomeTax: number;
  otherDeductions: Record<string, number> | null;
  totalDeductions: number;
  netPay: number;
  status: PayslipStatus;
  paymentReference: string | null;
  paymentDate: string | null;
  remarks: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PayrollAdjustment {
  id: string;
  organizationId: string;
  runId: string;
  employeeId: string;
  employeeName: string | null;
  type: AdjustmentType;
  category: string;
  amount: number;
  reason: string | null;
  status: AdjustmentStatus;
  appliedBy: string | null;
  appliedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaxSlab {
  upTo: number | null;
  rate: number;
}

export interface PayrollTaxSlab {
  id: string;
  organizationId: string;
  financialYear: string;
  slabs: TaxSlab[] | null;
  standardDeduction: number;
  cessRate: number;
  effectiveFrom: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------- response shapes */

export interface PayrollRunDetail extends PayrollRun {
  payslips: PayrollPayslip[];
  adjustments: PayrollAdjustment[];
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

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ListResponse<T> {
  data: T[];
  total: number;
}

/* ------------------------------------------------------------------ dtos */

export interface CreatePayrollRunDto {
  name?: string;
  periodStart: string;
  periodEnd: string;
  payFrequency?: PayFrequency;
  currency?: string;
}

export interface UpdatePayrollRunDto {
  name?: string;
  periodStart?: string;
  periodEnd?: string;
  payFrequency?: PayFrequency;
  currency?: string;
}

export interface ListPayrollRunsDto {
  search?: string;
  status?: PayrollRunStatus;
  payFrequency?: PayFrequency;
  page?: number;
  limit?: number;
}

export interface PayrollEmployeeInputDto {
  employeeId: string;
  employeeName: string;
  department?: string;
  designation?: string;
  basic?: number;
  allowances?: Record<string, number>;
  otherDeductions?: Record<string, number>;
}

export interface GeneratePayslipsDto {
  employees: PayrollEmployeeInputDto[];
}

export interface MarkPaidDto {
  paymentReference?: string;
  paymentDate?: string;
  remarks?: string;
}

export interface CreateAdjustmentDto {
  employeeId: string;
  employeeName: string;
  type: AdjustmentType;
  category?: string;
  amount: number;
  reason?: string;
}

export interface CreateTaxSlabDto {
  financialYear: string;
  slabs?: TaxSlab[];
  standardDeduction?: number;
  cessRate?: number;
  effectiveFrom?: string;
  active?: boolean;
}

export interface UpdateTaxSlabDto {
  slabs?: TaxSlab[];
  standardDeduction?: number;
  cessRate?: number;
  effectiveFrom?: string;
  active?: boolean;
}

/* ------------------------------------------- legacy types (barrel export) */

export interface Payroll {
  id: string;
  payrollCode: string;
  name: string;
  description: string | null;
  frequency: string;
  status: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  settings: Record<string, any>;
  metadata: Record<string, any>;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PayrollComponent {
  id: string;
  payrollId: string;
  code: string;
  name: string;
  description: string | null;
  componentType: string;
  calculationMethod: string;
  taxTreatment: string;
  defaultAmount: number;
  defaultRate: number;
  formula: Record<string, any> | null;
  tieredRates: Record<string, any>[] | null;
  conditions: Record<string, any> | null;
  limits: Record<string, any> | null;
  glMapping: Record<string, any> | null;
  isActive: boolean;
  displayOrder: number;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  createdAt: string;
}

export interface EmployeePayrollProfile {
  id: string;
  payrollId: string;
  employeeId: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string | null;
  department: string | null;
  position: string | null;
  location: string | null;
  employmentType: string;
  payType: string;
  payFrequency: string;
  baseSalary: number;
  hourlyRate: number;
  fte: number;
  hireDate: string | null;
  terminationDate: string | null;
  taxInfo: Record<string, any> | null;
  bankDetails: Record<string, any> | null;
  benefitEnrollments: Record<string, any>[] | null;
  customFields: Record<string, any> | null;
  isActive: boolean;
  createdAt: string;
}

export interface PayrollDashboard {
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

export interface CreatePayrollDto {
  payrollCode: string;
  name: string;
  description?: string;
  frequency: string;
  effectiveFrom: string;
  effectiveTo?: string;
  settings?: Record<string, any>;
  metadata?: Record<string, any>;
}

export interface UpdatePayrollDto {
  name?: string;
  description?: string;
  frequency?: string;
  status?: string;
  effectiveFrom?: string;
  effectiveTo?: string;
  settings?: Record<string, any>;
  metadata?: Record<string, any>;
  archived?: boolean;
}

export interface CreatePayrollComponentDto {
  payrollId: string;
  code: string;
  name: string;
  description?: string;
  componentType: string;
  calculationMethod?: string;
  taxTreatment?: string;
  defaultAmount?: number;
  defaultRate?: number;
  formula?: Record<string, any>;
  tieredRates?: Record<string, any>[];
  conditions?: Record<string, any>;
  limits?: Record<string, any>;
  glMapping?: Record<string, any>;
  isActive?: boolean;
  displayOrder?: number;
  effectiveFrom?: string;
  effectiveTo?: string;
}

export interface UpdatePayrollComponentDto {
  name?: string;
  description?: string;
  calculationMethod?: string;
  taxTreatment?: string;
  defaultAmount?: number;
  defaultRate?: number;
  formula?: Record<string, any>;
  tieredRates?: Record<string, any>[];
  conditions?: Record<string, any>;
  limits?: Record<string, any>;
  glMapping?: Record<string, any>;
  isActive?: boolean;
  displayOrder?: number;
  effectiveFrom?: string;
  effectiveTo?: string;
}

export interface CreateEmployeePayrollProfileDto {
  payrollId: string;
  employeeId: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email?: string;
  department?: string;
  position?: string;
  location?: string;
  employmentType?: string;
  payType?: string;
  payFrequency: string;
  baseSalary?: number;
  hourlyRate?: number;
  fte?: number;
  hireDate?: string;
  terminationDate?: string;
  taxInfo?: Record<string, any>;
  bankDetails?: Record<string, any>;
  benefitEnrollments?: Record<string, any>[];
  customFields?: Record<string, any>;
  isActive?: boolean;
}

export interface UpdateEmployeePayrollProfileDto {
  firstName?: string;
  lastName?: string;
  email?: string;
  department?: string;
  position?: string;
  location?: string;
  employmentType?: string;
  payType?: string;
  payFrequency?: string;
  baseSalary?: number;
  hourlyRate?: number;
  fte?: number;
  hireDate?: string;
  terminationDate?: string;
  taxInfo?: Record<string, any>;
  bankDetails?: Record<string, any>;
  benefitEnrollments?: Record<string, any>[];
  customFields?: Record<string, any>;
  isActive?: boolean;
}

/* ------------------------------------------------------------ api client */

function buildQuery(params?: Record<string, any>): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      sp.append(key, String(value));
    }
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export class PayrollManagementAPI {
  constructor(private client: APIClient) {}

  /* ---------------- runs ---------------- */

  async createRun(data: CreatePayrollRunDto): Promise<PayrollRun> {
    return this.client.post('/private/payroll-management/runs', data);
  }

  async listRuns(query?: ListPayrollRunsDto): Promise<PaginatedResponse<PayrollRun>> {
    return this.client.get(`/private/payroll-management/runs${buildQuery(query)}`);
  }

  async getRun(id: string): Promise<PayrollRunDetail> {
    return this.client.get(`/private/payroll-management/runs/${id}`);
  }

  async updateRun(id: string, data: UpdatePayrollRunDto): Promise<PayrollRun> {
    return this.client.patch(`/private/payroll-management/runs/${id}`, data);
  }

  async deleteRun(id: string): Promise<PayrollRun> {
    return this.client.delete(`/private/payroll-management/runs/${id}`);
  }

  async transitionRun(id: string, status: PayrollRunStatus): Promise<PayrollRun> {
    return this.client.post(`/private/payroll-management/runs/${id}/status`, { status });
  }

  async generatePayslips(id: string, data: GeneratePayslipsDto): Promise<PayrollPayslip[]> {
    return this.client.post(`/private/payroll-management/runs/${id}/generate`, data);
  }

  async listPayslips(id: string): Promise<ListResponse<PayrollPayslip>> {
    return this.client.get(`/private/payroll-management/runs/${id}/payslips`);
  }

  async markPaid(id: string, data?: MarkPaidDto): Promise<PayrollRun> {
    return this.client.post(`/private/payroll-management/runs/${id}/mark-paid`, data ?? {});
  }

  async reversePayslip(payslipId: string): Promise<PayrollPayslip> {
    return this.client.post(`/private/payroll-management/payslips/${payslipId}/reverse`);
  }

  async employeeHistory(employeeId: string): Promise<ListResponse<PayrollPayslip>> {
    return this.client.get(`/private/payroll-management/employees/${employeeId}/history`);
  }

  /* ---------------- adjustments ---------------- */

  async createAdjustment(id: string, data: CreateAdjustmentDto): Promise<PayrollAdjustment> {
    return this.client.post(`/private/payroll-management/runs/${id}/adjustments`, data);
  }

  async listAdjustments(runId?: string): Promise<ListResponse<PayrollAdjustment>> {
    return this.client.get(`/private/payroll-management/adjustments${buildQuery({ runId })}`);
  }

  async approveAdjustment(adjustmentId: string): Promise<PayrollAdjustment> {
    return this.client.post(`/private/payroll-management/adjustments/${adjustmentId}/approve`);
  }

  async rejectAdjustment(adjustmentId: string): Promise<PayrollAdjustment> {
    return this.client.post(`/private/payroll-management/adjustments/${adjustmentId}/reject`);
  }

  /* ---------------- tax slabs ---------------- */

  async createTaxSlab(data: CreateTaxSlabDto): Promise<PayrollTaxSlab> {
    return this.client.post('/private/payroll-management/tax-slabs', data);
  }

  async listTaxSlabs(): Promise<ListResponse<PayrollTaxSlab>> {
    return this.client.get('/private/payroll-management/tax-slabs');
  }

  async updateTaxSlab(id: string, data: UpdateTaxSlabDto): Promise<PayrollTaxSlab> {
    return this.client.patch(`/private/payroll-management/tax-slabs/${id}`, data);
  }

  /* ---------------- analytics ---------------- */

  async summary(): Promise<PayrollSummary> {
    return this.client.get('/private/payroll-management/summary');
  }
}

let payrollManagementAPIInstance: PayrollManagementAPI | null = null;

export function getPayrollManagementAPI(baseURL: string): PayrollManagementAPI {
  if (!payrollManagementAPIInstance) {
    payrollManagementAPIInstance = new PayrollManagementAPI(new APIClient({ baseURL }));
  }
  return payrollManagementAPIInstance;
}

export const payrollManagementAPI = getPayrollManagementAPI(API_BASE_URL);

export default PayrollManagementAPI;