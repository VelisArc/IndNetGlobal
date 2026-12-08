import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  PAY_PERIODS_PER_YEAR,
  PayFrequency,
  PayrollRun,
  PayrollRunStatus,
} from '../entities/payroll-run.entity';
import { PayrollPayslip, PayslipStatus } from '../entities/payroll-payslip.entity';
import {
  AdjustmentStatus,
  AdjustmentType,
  PayrollAdjustment,
} from '../entities/payroll-adjustment.entity';
import { PayrollTaxSlab, TaxSlab } from '../entities/payroll-tax-slab.entity';
import {
  CreateAdjustmentDto,
  CreatePayrollRunDto,
  CreateTaxSlabDto,
  GeneratePayslipsDto,
  ListPayrollRunsDto,
  MarkPaidDto,
  PayrollEmployeeInputDto,
  UpdatePayrollRunDto,
  UpdateTaxSlabDto,
} from '../dto';

const DEFAULT_SLABS: TaxSlab[] = [
  { upTo: 250000, rate: 0 },
  { upTo: 500000, rate: 5 },
  { upTo: 1000000, rate: 20 },
  { upTo: null, rate: 30 },
];

const PF_RATE = 0.12;
const PF_WAGE_CEILING = 15000;

@Injectable()
export class PayrollManagementService {
  constructor(
    @InjectRepository(PayrollRun) private readonly runRepo: Repository<PayrollRun>,
    @InjectRepository(PayrollPayslip) private readonly payslipRepo: Repository<PayrollPayslip>,
    @InjectRepository(PayrollAdjustment) private readonly adjustmentRepo: Repository<PayrollAdjustment>,
    @InjectRepository(PayrollTaxSlab) private readonly taxSlabRepo: Repository<PayrollTaxSlab>,
  ) {}

  // ---------- helpers ----------

  private round(value: number): number {
    return Number((Math.round((Number(value) || 0) * 100) / 100).toFixed(2));
  }

  private sumRecord(record?: Record<string, number>): number {
    if (!record) return 0;
    return Object.values(record).reduce((acc, v) => acc + (Number(v) || 0), 0);
  }

  professionalTax(monthlyGross: number): number {
    if (monthlyGross < 15000) return 0;
    if (monthlyGross < 25000) return 200;
    return 300;
  }

  async activeTaxConfig(organizationId: string): Promise<{ slabs: TaxSlab[]; standardDeduction: number; cessRate: number }> {
    const config = await this.taxSlabRepo.findOne({
      where: { organizationId, active: true },
      order: { effectiveFrom: 'DESC', createdAt: 'DESC' },
    });
    return {
      slabs: config?.slabs?.length ? config.slabs : DEFAULT_SLABS,
      standardDeduction: config ? Number(config.standardDeduction) : 50000,
      cessRate: config ? Number(config.cessRate) : 4,
    };
  }

  computeAnnualIncomeTax(annualTaxable: number, slabs: TaxSlab[], standardDeduction: number, cessRate: number): number {
    const taxable = Math.max(0, annualTaxable - standardDeduction);
    if (taxable <= 0) return 0;
    let tax = 0;
    let lowerBound = 0;
    for (const slab of slabs) {
      const upper = slab.upTo ?? Number.POSITIVE_INFINITY;
      if (taxable > lowerBound) {
        const taxableInSlab = Math.min(taxable, upper) - lowerBound;
        if (taxableInSlab > 0) tax += taxableInSlab * (slab.rate / 100);
      }
      lowerBound = upper;
      if (taxable <= upper) break;
    }
    const withCess = tax * (1 + cessRate / 100);
    return this.round(withCess);
  }

  private async findRunOrFail(organizationId: string, id: string): Promise<PayrollRun> {
    const run = await this.runRepo.findOne({ where: { id, organizationId, archived: false } });
    if (!run) throw new NotFoundException(`Payroll run ${id} not found`);
    return run;
  }

  private assertEditable(run: PayrollRun) {
    if (![PayrollRunStatus.DRAFT, PayrollRunStatus.CALCULATING, PayrollRunStatus.REVIEW].includes(run.status)) {
      throw new BadRequestException(`Payroll run in ${run.status} state cannot be modified`);
    }
  }

  private async recalcRunTotals(organizationId: string, runId: string): Promise<void> {
    const payslips = await this.payslipRepo.find({ where: { organizationId, runId } });
    const gross = payslips.reduce((s, p) => s + Number(p.grossPay), 0);
    const deductions = payslips.reduce((s, p) => s + Number(p.totalDeductions), 0);
    const net = payslips.reduce((s, p) => s + Number(p.netPay), 0);
    const employer = payslips.reduce((s, p) => s + Number(p.pfEmployer), 0);
    await this.runRepo.update({ id: runId, organizationId }, {
      employeeCount: payslips.length,
      grossTotal: this.round(gross),
      deductionTotal: this.round(deductions),
      netTotal: this.round(net),
      employerContributionTotal: this.round(employer),
    });
  }

  // ---------- runs ----------

  async createRun(organizationId: string, dto: CreatePayrollRunDto, userId: string): Promise<PayrollRun> {
    const run = this.runRepo.create({
      organizationId,
      createdById: userId,
      runCode: `PR-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      name: dto.name,
      periodStart: dto.periodStart ? new Date(dto.periodStart) : undefined,
      periodEnd: dto.periodEnd ? new Date(dto.periodEnd) : undefined,
      payFrequency: dto.payFrequency ?? PayFrequency.MONTHLY,
      currency: dto.currency ?? 'INR',
      status: PayrollRunStatus.DRAFT,
    });
    return this.runRepo.save(run);
  }

  async listRuns(organizationId: string, query: ListPayrollRunsDto) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const qb = this.runRepo.createQueryBuilder('r')
      .where('r.organizationId = :organizationId', { organizationId })
      .andWhere('r.archived = false')
      .orderBy('r.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.search) qb.andWhere('(LOWER(r.name) ILIKE :s OR LOWER(r.runCode) ILIKE :s)', { s: `%${query.search}%` });
    if (query.status) qb.andWhere('r.status = :status', { status: query.status });
    if (query.payFrequency) qb.andWhere('r.payFrequency = :f', { f: query.payFrequency });
    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getRun(organizationId: string, id: string) {
    const run = await this.findRunOrFail(organizationId, id);
    const payslips = await this.payslipRepo.find({ where: { organizationId, runId: id }, order: { employeeName: 'ASC' } });
    const adjustments = await this.adjustmentRepo.find({ where: { organizationId, runId: id }, order: { createdAt: 'DESC' } });
    return { ...run, payslips, adjustments };
  }

  async updateRun(organizationId: string, id: string, dto: UpdatePayrollRunDto) {
    const run = await this.findRunOrFail(organizationId, id);
    if (dto.status && dto.status !== run.status) {
      this.assertStatusTransition(run.status, dto.status);
      run.status = dto.status;
    }
    if (dto.name) run.name = dto.name;
    if (dto.periodStart) run.periodStart = new Date(dto.periodStart);
    if (dto.periodEnd) run.periodEnd = new Date(dto.periodEnd);
    if (dto.payFrequency) run.payFrequency = dto.payFrequency;
    return this.runRepo.save(run);
  }

  private assertStatusTransition(from: PayrollRunStatus, to: PayrollRunStatus) {
    const allowed: Record<PayrollRunStatus, PayrollRunStatus[]> = {
      [PayrollRunStatus.DRAFT]: [PayrollRunStatus.CALCULATING, PayrollRunStatus.CANCELLED],
      [PayrollRunStatus.CALCULATING]: [PayrollRunStatus.REVIEW, PayrollRunStatus.CANCELLED],
      [PayrollRunStatus.REVIEW]: [PayrollRunStatus.CALCULATING, PayrollRunStatus.APPROVED, PayrollRunStatus.CANCELLED],
      [PayrollRunStatus.APPROVED]: [PayrollRunStatus.PROCESSED, PayrollRunStatus.CANCELLED],
      [PayrollRunStatus.PROCESSED]: [PayrollRunStatus.PAID],
      [PayrollRunStatus.PAID]: [],
      [PayrollRunStatus.CANCELLED]: [],
    };
    if (!(allowed[from] ?? []).includes(to)) {
      throw new BadRequestException(`Invalid payroll transition from ${from} to ${to}`);
    }
  }

  async transitionRun(organizationId: string, id: string, status: PayrollRunStatus, userId?: string) {
    const run = await this.findRunOrFail(organizationId, id);
    this.assertStatusTransition(run.status, status);
    if (status === PayrollRunStatus.APPROVED) {
      const count = await this.payslipRepo.count({ where: { organizationId, runId: id } });
      if (count === 0) throw new BadRequestException('Cannot approve a payroll run without payslips');
      const pending = await this.adjustmentRepo.count({ where: { organizationId, runId: id, status: AdjustmentStatus.PENDING } });
      if (pending > 0) throw new BadRequestException(`${pending} adjustment(s) are still pending approval`);
      run.approvedBy = userId;
      run.approvedAt = new Date();
    }
    if (status === PayrollRunStatus.PROCESSED) run.processedAt = new Date();
    if (status === PayrollRunStatus.PAID) run.paidAt = new Date();
    run.status = status;
    return this.runRepo.save(run);
  }

  async archiveRun(organizationId: string, id: string) {
    const run = await this.findRunOrFail(organizationId, id);
    run.archived = true;
    return this.runRepo.save(run);
  }

  // ---------- payslip generation ----------

  async generatePayslips(organizationId: string, runId: string, dto: GeneratePayslipsDto) {
    const run = await this.findRunOrFail(organizationId, runId);
    this.assertEditable(run);
    if (!dto.employees?.length) throw new BadRequestException('At least one employee is required');

    const existing = await this.payslipRepo.find({ where: { organizationId, runId } });
    await this.payslipRepo.remove(existing);

    const tax = await this.activeTaxConfig(organizationId);
    const periodsPerYear = PAY_PERIODS_PER_YEAR[run.payFrequency] ?? 12;
    const payslips: PayrollPayslip[] = [];

    for (const employee of dto.employees) {
      const basic = Number(employee.basic ?? 0);
      const allowances = employee.allowances ?? {};
      const grossPay = this.round(basic + this.sumRecord(allowances));
      const monthlyEquivalent = grossPay * (periodsPerYear / 12);
      const pfBase = Math.min(basic, PF_WAGE_CEILING);
      const pfEmployee = this.round(pfBase * PF_RATE);
      const pfEmployer = this.round(pfBase * PF_RATE);
      const professionalTax = this.professionalTax(monthlyEquivalent);
      const annualGross = grossPay * periodsPerYear;
      const annualTax = this.computeAnnualIncomeTax(annualGross, tax.slabs, tax.standardDeduction, tax.cessRate);
      const incomeTax = this.round(annualTax / periodsPerYear);
      const otherDeductions = employee.otherDeductions ?? {};
      const otherTotal = this.sumRecord(otherDeductions);
      const totalDeductions = this.round(pfEmployee + professionalTax + incomeTax + otherTotal);
      const netPay = this.round(grossPay - totalDeductions);

      payslips.push(this.payslipRepo.create({
        organizationId,
        runId,
        employeeId: employee.employeeId,
        employeeName: employee.employeeName,
        department: employee.department,
        designation: employee.designation,
        basicPay: basic,
        allowances,
        grossPay,
        pfEmployee,
        pfEmployer,
        professionalTax,
        incomeTax,
        otherDeductions,
        totalDeductions,
        netPay,
        status: PayslipStatus.DRAFT,
      }));
    }

    const saved = await this.payslipRepo.save(payslips);
    await this.recalcRunTotals(organizationId, runId);
    await this.runRepo.update({ id: runId, organizationId }, { status: PayrollRunStatus.CALCULATING });
    return saved;
  }

  async listPayslips(organizationId: string, runId: string) {
    await this.findRunOrFail(organizationId, runId);
    const data = await this.payslipRepo.find({ where: { organizationId, runId }, order: { employeeName: 'ASC' } });
    return { data, total: data.length };
  }

  async employeeHistory(organizationId: string, employeeId: string) {
    const data = await this.payslipRepo.find({
      where: { organizationId, employeeId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
    return { data, total: data.length };
  }

  async markPaid(organizationId: string, runId: string, dto: MarkPaidDto) {
    const run = await this.findRunOrFail(organizationId, runId);
    if (run.status !== PayrollRunStatus.PROCESSED) {
      throw new BadRequestException('Only a processed payroll run can be marked paid');
    }
    await this.payslipRepo.update({ organizationId, runId }, {
      status: PayslipStatus.PAID,
      paymentDate: new Date(),
      paymentReference: dto.paymentReference ?? `PAY-${Date.now().toString(36).toUpperCase()}`,
    });
    run.status = PayrollRunStatus.PAID;
    run.paidAt = new Date();
    return this.runRepo.save(run);
  }

  async reversePayslip(organizationId: string, payslipId: string) {
    const payslip = await this.payslipRepo.findOne({ where: { id: payslipId, organizationId } });
    if (!payslip) throw new NotFoundException(`Payslip ${payslipId} not found`);
    if (payslip.status !== PayslipStatus.PAID) {
      throw new BadRequestException('Only a paid payslip can be reversed');
    }
    payslip.status = PayslipStatus.REVERSED;
    payslip.remarks = 'Reversed';
    const saved = await this.payslipRepo.save(payslip);
    await this.recalcRunTotals(organizationId, payslip.runId);
    return saved;
  }

  // ---------- adjustments ----------

  async createAdjustment(organizationId: string, runId: string, dto: CreateAdjustmentDto) {
    const run = await this.findRunOrFail(organizationId, runId);
    this.assertEditable(run);
    const adjustment = this.adjustmentRepo.create({
      organizationId,
      runId,
      employeeId: dto.employeeId,
      employeeName: dto.employeeName,
      type: dto.type,
      category: dto.category,
      amount: this.round(dto.amount),
      reason: dto.reason,
      status: AdjustmentStatus.PENDING,
    });
    return this.adjustmentRepo.save(adjustment);
  }

  async listAdjustments(organizationId: string, runId?: string) {
    const where: any = { organizationId };
    if (runId) where.runId = runId;
    const data = await this.adjustmentRepo.find({ where, order: { createdAt: 'DESC' }, take: 200 });
    return { data, total: data.length };
  }

  async reviewAdjustment(organizationId: string, adjustmentId: string, approve: boolean, userId?: string) {
    const adjustment = await this.adjustmentRepo.findOne({ where: { id: adjustmentId, organizationId } });
    if (!adjustment) throw new NotFoundException(`Adjustment ${adjustmentId} not found`);
    if (adjustment.status !== AdjustmentStatus.PENDING) {
      throw new BadRequestException('Only pending adjustments can be reviewed');
    }
    adjustment.status = approve ? AdjustmentStatus.APPROVED : AdjustmentStatus.REJECTED;
    adjustment.appliedBy = userId;
    adjustment.appliedAt = new Date();
    const saved = await this.adjustmentRepo.save(adjustment);
    if (approve) await this.applyAdjustment(organizationId, saved.id, userId);
    return saved;
  }

  async applyAdjustment(organizationId: string, adjustmentId: string, userId?: string) {
    const adjustment = await this.adjustmentRepo.findOne({ where: { id: adjustmentId, organizationId } });
    if (!adjustment) throw new NotFoundException(`Adjustment ${adjustmentId} not found`);
    if (adjustment.status !== AdjustmentStatus.APPROVED) {
      throw new BadRequestException('Only approved adjustments can be applied');
    }
    const payslip = await this.payslipRepo.findOne({
      where: { organizationId, runId: adjustment.runId, employeeId: adjustment.employeeId },
    });
    if (!payslip) throw new NotFoundException('No payslip found for the adjustment employee');
    const amount = Number(adjustment.amount);
    if (adjustment.type === AdjustmentType.EARNING) {
      payslip.grossPay = this.round(Number(payslip.grossPay) + amount);
      payslip.netPay = this.round(Number(payslip.netPay) + amount);
    } else {
      payslip.otherDeductions = { ...(payslip.otherDeductions ?? {}), [adjustment.category]: amount };
      const otherTotal = this.sumRecord(payslip.otherDeductions);
      payslip.totalDeductions = this.round(
        Number(payslip.pfEmployee) + Number(payslip.professionalTax) + Number(payslip.incomeTax) + otherTotal,
      );
      payslip.netPay = this.round(Number(payslip.grossPay) - Number(payslip.totalDeductions));
    }
    await this.payslipRepo.save(payslip);
    adjustment.status = AdjustmentStatus.APPLIED;
    adjustment.appliedBy = userId;
    adjustment.appliedAt = new Date();
    await this.adjustmentRepo.save(adjustment);
    await this.recalcRunTotals(organizationId, adjustment.runId);
    return payslip;
  }

  // ---------- tax slabs ----------

  async createTaxSlab(organizationId: string, dto: CreateTaxSlabDto) {
    const config = this.taxSlabRepo.create({
      organizationId,
      financialYear: dto.financialYear,
      slabs: dto.slabs ?? DEFAULT_SLABS,
      standardDeduction: dto.standardDeduction ?? 50000,
      cessRate: dto.cessRate ?? 4,
      effectiveFrom: dto.effectiveFrom ? new Date(dto.effectiveFrom) : new Date(),
      active: dto.active ?? true,
    });
    if (config.active) {
      await this.taxSlabRepo.update({ organizationId, active: true }, { active: false });
    }
    return this.taxSlabRepo.save(config);
  }

  async listTaxSlabs(organizationId: string) {
    const data = await this.taxSlabRepo.find({ where: { organizationId }, order: { createdAt: 'DESC' } });
    return { data, total: data.length };
  }

  async updateTaxSlab(organizationId: string, id: string, dto: UpdateTaxSlabDto) {
    const config = await this.taxSlabRepo.findOne({ where: { id, organizationId } });
    if (!config) throw new NotFoundException(`Tax configuration ${id} not found`);
    if (dto.slabs) config.slabs = dto.slabs;
    if (dto.standardDeduction !== undefined) config.standardDeduction = dto.standardDeduction;
    if (dto.cessRate !== undefined) config.cessRate = dto.cessRate;
    if (dto.effectiveFrom) config.effectiveFrom = new Date(dto.effectiveFrom);
    if (dto.active !== undefined) {
      config.active = dto.active;
      if (dto.active) await this.taxSlabRepo.update({ organizationId, active: true }, { active: false });
    }
    return this.taxSlabRepo.save(config);
  }

  // ---------- summary ----------

  async summary(organizationId: string) {
    const [runs, byStatusRaw, payslips] = await Promise.all([
      this.runRepo.find({ where: { organizationId, archived: false }, order: { createdAt: 'DESC' }, take: 50 }),
      this.runRepo.createQueryBuilder('r').select('r.status', 'status').addSelect('COUNT(*)', 'count')
        .where('r.organizationId = :organizationId AND r.archived = false', { organizationId }).groupBy('r.status').getRawMany(),
      this.payslipRepo.find({ where: { organizationId } }),
    ]);
    const paid = payslips.filter((p) => p.status === PayslipStatus.PAID);
    return {
      totalRuns: runs.length,
      byStatus: Object.fromEntries(byStatusRaw.map((r) => [r.status, Number(r.count)])),
      totalPayslips: payslips.length,
      totalEmployees: new Set(payslips.map((p) => p.employeeId)).size,
      totalGross: this.round(payslips.reduce((s, p) => s + Number(p.grossPay), 0)),
      totalDeductions: this.round(payslips.reduce((s, p) => s + Number(p.totalDeductions), 0)),
      totalNet: this.round(payslips.reduce((s, p) => s + Number(p.netPay), 0)),
      totalEmployerPf: this.round(payslips.reduce((s, p) => s + Number(p.pfEmployer), 0)),
      paidPayslips: paid.length,
      pendingAdjustments: await this.adjustmentRepo.count({ where: { organizationId, status: AdjustmentStatus.PENDING } }),
    };
  }
}
