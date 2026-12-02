import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, Repository } from 'typeorm';

import {
  WorkforceEmployee,
  WorkforceShift,
  WorkforceTimeEntry,
  WorkforceLeaveRequest,
  WorkforcePayrollPeriod,
  WorkforcePayslip,
} from '../entities';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import {
  attendanceScore,
  computeLeaveDays,
  computePayroll,
  computeWorkMinutes,
  leaveAccrual,
  overtimeMinutes,
  prorateSalary,
  round2,
} from '../workforce-math.util';

export interface WorkforceActor {
  id: string;
  organization_id: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ROWS = 500;
const PAID_LEAVE_TYPES = ['casual', 'sick', 'earned', 'maternity'];

/**
 * Workforce management engine: employee master, shifts, clock entries,
 * leave approvals and a deterministic payroll run. Every read and write is
 * scoped to the caller's organisation; document numbers are server generated.
 */
@Injectable()
export class WorkforceService {
  private readonly logger = new Logger(WorkforceService.name);

  constructor(
    @InjectRepository(WorkforceEmployee)
    private readonly employees: Repository<WorkforceEmployee>,
    @InjectRepository(WorkforceShift)
    private readonly shifts: Repository<WorkforceShift>,
    @InjectRepository(WorkforceTimeEntry)
    private readonly entries: Repository<WorkforceTimeEntry>,
    @InjectRepository(WorkforceLeaveRequest)
    private readonly leaves: Repository<WorkforceLeaveRequest>,
    @InjectRepository(WorkforcePayrollPeriod)
    private readonly periods: Repository<WorkforcePayrollPeriod>,
    @InjectRepository(WorkforcePayslip)
    private readonly payslips: Repository<WorkforcePayslip>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): WorkforceActor {
    // The caller's organisation is authoritative; the id only attributes the
    // audit trail to a named member.
    return { id: userId, organization_id: organizationId };
  }

  private async nextNumber(
    repo: Repository<any>,
    organizationId: string,
    field: string,
    prefix: string,
  ): Promise<string> {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await repo
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere(`e.${field} LIKE :pattern`, { pattern: `${prefix}-${stamp}-%` })
      .getCount();
    return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`;
  }

  private async log(
    actor: WorkforceActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`Workforce audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    organizationId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(organizationId, topic, data);
    } catch (error) {
      this.logger.warn(`Workforce event ${topic} could not be dispatched: ${String(error)}`);
    }
  }

  private assertDate(value: string, label: string): void {
    if (!DATE_RE.test(value) || Number.isNaN(new Date(value).getTime())) {
      throw new BadRequestException(`${label} must be a valid YYYY-MM-DD date`);
    }
  }

  // ---------------------------------------------------------------- Employees

  async createEmployee(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.employee_code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('employee_code is required');

    const duplicate = await this.employees.findOne({
      where: { organizationId, employeeCode: code },
    });
    if (duplicate) throw new ConflictException(`Employee code ${code} already exists`);
    if (input.joining_date) this.assertDate(String(input.joining_date), 'joining_date');

    const employee = this.employees.create({
      organizationId,
      employeeCode: code,
      fullName: String(input.full_name || '').trim(),
      email: input.email || null,
      department: input.department || null,
      designation: input.designation || null,
      employmentType: input.employment_type || 'full_time',
      status: 'active',
      joiningDate: input.joining_date || null,
      baseSalary: Number(input.base_salary) || 0,
      currency: String(input.currency || 'INR').toUpperCase(),
      standardMinutesPerDay: Number(input.standard_minutes_per_day) || 480,
      overtimeEligible: Boolean(input.overtime_eligible),
      pfRatePct: Number(input.pf_rate_pct) ?? 12,
      professionalTax: Number(input.professional_tax) || 0,
      bankReference: input.bank_reference || null,
      notes: input.notes || null,
    });
    const saved = await this.employees.save(employee);
    await this.log(actor, 'workforce.employee.created', 'workforce_employee', saved.id, {
      employee_code: saved.employeeCode,
    });
    await this.emit(organizationId, 'workforce.employee.created', {
      employee_id: saved.id,
      employee_code: saved.employeeCode,
    });
    return saved;
  }

  async listEmployees(
    organizationId: string,
    filters: { status?: string; department?: string; page?: number; limit?: number },
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.employees
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('e.status = :status', { status: filters.status });
    }
    if (filters.department) {
      qb.andWhere('e.department = :department', { department: filters.department });
    }
    const [items, total] = await qb
      .orderBy('e.employee_code', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  /**
   * Minimal employee projection for learning/compliance workflows. Payroll,
   * banking and personal notes are deliberately excluded from this boundary.
   */
  async listTrainingRoster(
    organizationId: string,
    filters: { department?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 100));
    const qb = this.employees
      .createQueryBuilder('e')
      .select(['e.id', 'e.fullName', 'e.department', 'e.designation'])
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere('e.status IN (:...statuses)', { statuses: ['active', 'on_leave'] });
    const department = filters.department?.trim();
    if (department) {
      qb.andWhere('LOWER(e.department) = LOWER(:department)', { department });
    }
    const [items, total] = await qb
      .orderBy('e.employee_code', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return {
      items: items.map((employee) => ({
        id: employee.id,
        full_name: employee.fullName,
        department: employee.department || null,
        designation: employee.designation || null,
      })),
      total,
      page,
      limit,
    };
  }

  async getEmployee(organizationId: string, id: string) {
    const employee = await this.employees.findOne({
      where: { id, organizationId },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    const approvedLeaves = await this.leaves
      .createQueryBuilder('l')
      .where('l.organization_id = :organizationId', { organizationId })
      .andWhere('l.employee_id = :employeeId', { employeeId: id })
      .andWhere('l.status = :status', { status: 'approved' })
      .andWhere("l.leave_type <> 'unpaid'")
      .getMany();
    const usedDays = approvedLeaves.reduce(
      (sum, leave) => sum + Number(leave.chargeableDays || 0),
      0,
    );
    const accrual = leaveAccrual({
      joining_date: employee.joiningDate || new Date().toISOString().slice(0, 10),
      used_days: usedDays,
    });
    return { ...employee, leave_balance: accrual };
  }

  async updateEmployee(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const employee = await this.employees.findOne({ where: { id, organizationId } });
    if (!employee) throw new NotFoundException('Employee not found');
    if (employee.status === 'terminated') {
      throw new BadRequestException('A terminated employee record is read-only');
    }
    const whitelist: Array<keyof WorkforceEmployee> = [
      'fullName', 'email', 'department', 'designation', 'baseSalary',
      'standardMinutesPerDay', 'overtimeEligible', 'pfRatePct',
      'professionalTax', 'bankReference', 'notes',
    ];
    const fromDto: Record<string, keyof WorkforceEmployee> = {
      full_name: 'fullName', email: 'email', department: 'department',
      designation: 'designation', base_salary: 'baseSalary',
      standard_minutes_per_day: 'standardMinutesPerDay',
      overtime_eligible: 'overtimeEligible', pf_rate_pct: 'pfRatePct',
      professional_tax: 'professionalTax', bank_reference: 'bankReference',
      notes: 'notes',
    };
    const changed: string[] = [];
    for (const [dtoField, property] of Object.entries(fromDto)) {
      if (input[dtoField] !== undefined) {
        (employee as any)[property] = input[dtoField];
        changed.push(dtoField);
      }
    }
    void whitelist;
    const saved = await this.employees.save(employee);
    await this.log(actor, 'workforce.employee.updated', 'workforce_employee', id, { changed });
    return saved;
  }

  async changeEmployeeStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const employee = await this.employees.findOne({ where: { id, organizationId } });
    if (!employee) throw new NotFoundException('Employee not found');
    const previous = employee.status;
    if (previous === status) return employee;
    if (previous === 'terminated') {
      throw new BadRequestException('A terminated employee cannot be reactivated');
    }
    employee.status = status as any;
    const saved = await this.employees.save(employee);
    await this.log(actor, 'workforce.employee.status_changed', 'workforce_employee', id, {
      from: previous,
      to: status,
    });
    await this.emit(organizationId, 'workforce.employee.status_changed', {
      employee_id: id,
      from: previous,
      to: status,
    });
    return saved;
  }

  // ------------------------------------------------------------------- Shifts

  async createShift(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const employee = await this.employees.findOne({
      where: { id: input.employee_id, organizationId },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    this.assertDate(String(input.shift_date), 'shift_date');
    const shift = this.shifts.create({
      organizationId,
      employeeId: employee.id,
      shiftDate: input.shift_date,
      plannedStart: input.planned_start ? new Date(input.planned_start) : null,
      plannedEnd: input.planned_end ? new Date(input.planned_end) : null,
      breakMinutes: Number(input.break_minutes) || 0,
      location: input.location || null,
      status: input.status || 'planned',
      notes: input.notes || null,
    });
    const saved = await this.shifts.save(shift);
    await this.log(actor, 'workforce.shift.created', 'workforce_shift', saved.id, {
      employee_id: employee.id,
      shift_date: saved.shiftDate,
    });
    return saved;
  }

  async listShifts(
    organizationId: string,
    filters: { employeeId?: string; from?: string; to?: string; page?: number; limit?: number },
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.shifts
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId });
    if (filters.employeeId) qb.andWhere('s.employee_id = :employeeId', { employeeId: filters.employeeId });
    if (filters.from) qb.andWhere('s.shift_date >= :from', { from: filters.from });
    if (filters.to) qb.andWhere('s.shift_date <= :to', { to: filters.to });
    const [items, total] = await qb
      .orderBy('s.shift_date', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async setShiftStatus(userId: string, organizationId: string, id: string, status: string) {
    const actor = this.actor(userId, organizationId);
    const shift = await this.shifts.findOne({ where: { id, organizationId } });
    if (!shift) throw new NotFoundException('Shift not found');
    shift.status = status as any;
    const saved = await this.shifts.save(shift);
    await this.log(actor, 'workforce.shift.status_changed', 'workforce_shift', id, { status });
    return saved;
  }

  // ------------------------------------------------------------- Clock entries

  async recordTimeEntry(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const employee = await this.employees.findOne({
      where: { id: input.employee_id, organizationId },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    if (employee.status === 'terminated') {
      throw new BadRequestException('Terminated employees cannot record attendance');
    }
    const clockIn = new Date(input.clock_in);
    if (Number.isNaN(clockIn.getTime())) throw new BadRequestException('clock_in is invalid');
    const clockOut = input.clock_out ? new Date(input.clock_out) : null;
    if (clockOut && Number.isNaN(clockOut.getTime())) {
      throw new BadRequestException('clock_out is invalid');
    }
    const computed = computeWorkMinutes({
      clock_in: clockIn,
      clock_out: clockOut || clockIn,
      break_minutes: Number(input.break_minutes) || 0,
    });
    const overtime = employee.overtimeEligible
      ? overtimeMinutes({
          work_minutes: computed.work_minutes,
          standard_minutes: Number(employee.standardMinutesPerDay) || 480,
        })
      : { overtime_minutes: 0, threshold_minutes: 0, billable_buckets: 0 };

    const entry = this.entries.create({
      organizationId,
      employeeId: employee.id,
      shiftId: input.shift_id || null,
      clockIn,
      clockOut,
      breakMinutes: computed.break_minutes,
      workMinutes: computed.work_minutes,
      overtimeMinutes: overtime.overtime_minutes,
      entryType: input.entry_type || 'manual',
      status: 'draft',
      notes: input.notes || null,
    });
    const saved = await this.entries.save(entry);
    await this.log(actor, 'workforce.time_entry.recorded', 'workforce_time_entry', saved.id, {
      employee_id: employee.id,
      work_minutes: saved.workMinutes,
      overtime_minutes: saved.overtimeMinutes,
    });
    return saved;
  }

  async listTimeEntries(
    organizationId: string,
    filters: { employeeId?: string; status?: string; from?: string; to?: string; page?: number; limit?: number },
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.entries
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (filters.employeeId) qb.andWhere('e.employee_id = :employeeId', { employeeId: filters.employeeId });
    if (filters.status && filters.status !== 'all') qb.andWhere('e.status = :status', { status: filters.status });
    if (filters.from) qb.andWhere('e.clock_in >= :from', { from: new Date(filters.from) });
    if (filters.to) qb.andWhere('e.clock_in <= :to', { to: new Date(`${filters.to}T23:59:59Z`) });
    const [items, total] = await qb
      .orderBy('e.clock_in', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async reviewTimeEntry(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
    notes?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const entry = await this.entries.findOne({ where: { id, organizationId } });
    if (!entry) throw new NotFoundException('Time entry not found');
    if (entry.status !== 'draft') {
      throw new BadRequestException('Only draft time entries can be reviewed');
    }
    entry.status = status as any;
    entry.notes = notes || entry.notes;
    entry.approvedBy = status === 'approved' ? actor.id : null;
    entry.approvedAt = status === 'approved' ? new Date() : null;
    const saved = await this.entries.save(entry);
    await this.log(actor, 'workforce.time_entry.reviewed', 'workforce_time_entry', id, { status });
    return saved;
  }

  // ------------------------------------------------------------------- Leaves

  async createLeave(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const employee = await this.employees.findOne({
      where: { id: input.employee_id, organizationId },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    this.assertDate(String(input.start_date), 'start_date');
    this.assertDate(String(input.end_date), 'end_date');
    if (input.end_date < input.start_date) {
      throw new BadRequestException('end_date cannot precede start_date');
    }
    const days = computeLeaveDays({
      start_date: input.start_date,
      end_date: input.end_date,
      half_days: Number(input.half_days) || 0,
      holidays: input.holidays || [],
      weekly_off_days: input.weekly_off_days || [0, 6],
    });
    if (days.chargeable_days <= 0) {
      throw new BadRequestException('The requested leave has no chargeable days');
    }
    const overlap = await this.leaves
      .createQueryBuilder('l')
      .where('l.organization_id = :organizationId', { organizationId })
      .andWhere('l.employee_id = :employeeId', { employeeId: employee.id })
      .andWhere('l.status = :status', { status: 'approved' })
      .andWhere('l.start_date <= :end', { end: input.end_date })
      .andWhere('l.end_date >= :start', { start: input.start_date })
      .getOne();
    if (overlap) throw new ConflictException('An approved leave already overlaps this period');

    const leave = this.leaves.create({
      organizationId,
      employeeId: employee.id,
      leaveType: input.leave_type,
      startDate: input.start_date,
      endDate: input.end_date,
      calendarDays: days.calendar_days,
      chargeableDays: days.chargeable_days,
      excludedDays: days.excluded_days,
      reason: input.reason || null,
      status: 'draft',
    });
    const saved = await this.leaves.save(leave);
    await this.log(actor, 'workforce.leave.created', 'workforce_leave_request', saved.id, {
      employee_id: employee.id,
      chargeable_days: saved.chargeableDays,
    });
    return saved;
  }

  async submitLeave(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const leave = await this.leaves.findOne({ where: { id, organizationId } });
    if (!leave) throw new NotFoundException('Leave request not found');
    if (leave.status !== 'draft') throw new BadRequestException('Only draft leaves can be submitted');
    leave.status = 'submitted';
    const saved = await this.leaves.save(leave);
    await this.log(actor, 'workforce.leave.submitted', 'workforce_leave_request', id);
    await this.emit(organizationId, 'workforce.leave.submitted', {
      leave_id: id,
      employee_id: leave.employeeId,
    });
    return saved;
  }

  async reviewLeave(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
    decisionNotes?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const leave = await this.leaves.findOne({ where: { id, organizationId } });
    if (!leave) throw new NotFoundException('Leave request not found');
    if (leave.status !== 'submitted') {
      throw new BadRequestException('Only submitted leaves can be decided');
    }
    if (status === 'approved') {
      const overlap = await this.leaves
        .createQueryBuilder('l')
        .where('l.organization_id = :organizationId', { organizationId })
        .andWhere('l.employee_id = :employeeId', { employeeId: leave.employeeId })
        .andWhere('l.id <> :id', { id })
        .andWhere('l.status = :status', { status: 'approved' })
        .andWhere('l.start_date <= :end', { end: leave.endDate })
        .andWhere('l.end_date >= :start', { start: leave.startDate })
        .getOne();
      if (overlap) throw new ConflictException('An approved leave already overlaps this period');
      if (PAID_LEAVE_TYPES.includes(leave.leaveType)) {
        const employee = await this.employees.findOne({
          where: { id: leave.employeeId, organizationId },
        });
        const used = await this.leaves
          .createQueryBuilder('l')
          .where('l.organization_id = :organizationId', { organizationId })
          .andWhere('l.employee_id = :employeeId', { employeeId: leave.employeeId })
          .andWhere('l.status = :status', { status: 'approved' })
          .andWhere("l.leave_type <> 'unpaid'")
          .getMany();
        const balance = leaveAccrual({
          joining_date: employee?.joiningDate || new Date().toISOString().slice(0, 10),
          used_days: used.reduce((sum, item) => sum + Number(item.chargeableDays || 0), 0),
        });
        if (balance.available_days < Number(leave.chargeableDays)) {
          throw new BadRequestException(
            `Insufficient leave balance: ${balance.available_days} available, ${leave.chargeableDays} requested`,
          );
        }
      }
    }
    leave.status = status as any;
    leave.approvedBy = actor.id;
    leave.approvedAt = new Date();
    leave.decisionNotes = decisionNotes || null;
    const saved = await this.leaves.save(leave);
    await this.log(actor, 'workforce.leave.reviewed', 'workforce_leave_request', id, { status });
    await this.emit(organizationId, 'workforce.leave.reviewed', {
      leave_id: id,
      employee_id: leave.employeeId,
      status,
    });
    return saved;
  }

  async listLeaves(
    organizationId: string,
    filters: { employeeId?: string; status?: string; page?: number; limit?: number },
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.leaves
      .createQueryBuilder('l')
      .where('l.organization_id = :organizationId', { organizationId });
    if (filters.employeeId) qb.andWhere('l.employee_id = :employeeId', { employeeId: filters.employeeId });
    if (filters.status && filters.status !== 'all') qb.andWhere('l.status = :status', { status: filters.status });
    const [items, total] = await qb
      .orderBy('l.start_date', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  // ------------------------------------------------------------- Payroll runs

  async createPayrollPeriod(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    this.assertDate(String(input.period_start), 'period_start');
    this.assertDate(String(input.period_end), 'period_end');
    if (input.period_end < input.period_start) {
      throw new BadRequestException('period_end cannot precede period_start');
    }
    const duplicate = await this.periods.findOne({
      where: { organizationId, periodCode: input.period_code },
    });
    if (duplicate) throw new ConflictException('Payroll period code already exists');
    const period = this.periods.create({
      organizationId,
      periodCode: input.period_code,
      periodStart: input.period_start,
      periodEnd: input.period_end,
      currency: String(input.currency || 'INR').toUpperCase(),
      workingDays: Number(input.working_days) || 1,
      status: 'draft',
      notes: input.notes || null,
    });
    const saved = await this.periods.save(period);
    await this.log(actor, 'workforce.payroll_period.created', 'workforce_payroll_period', saved.id, {
      period_code: saved.periodCode,
    });
    return saved;
  }

  async calculatePayroll(userId: string, organizationId: string, periodId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const period = await this.periods.findOne({ where: { id: periodId, organizationId } });
    if (!period) throw new NotFoundException('Payroll period not found');
    if (!['draft', 'calculated'].includes(period.status)) {
      throw new BadRequestException('Only draft or calculated periods can be recalculated');
    }

    const result = await this.dataSource.transaction(async (manager) => {
      const periodRepo = manager.getRepository(WorkforcePayrollPeriod);
      const slipRepo = manager.getRepository(WorkforcePayslip);
      const employeeRepo = manager.getRepository(WorkforceEmployee);
      const entryRepo = manager.getRepository(WorkforceTimeEntry);
      const leaveRepo = manager.getRepository(WorkforceLeaveRequest);

      await slipRepo.delete({ organizationId, periodId });

      const employees = await employeeRepo.find({
        where: { organizationId, status: 'active' },
        order: { employeeCode: 'ASC' },
      });
      const workingDays = Math.max(1, Number(input.working_days) || period.workingDays || 1);
      const holidaySet = new Set<string>(input.holidays || []);
      const start = new Date(`${period.periodStart}T00:00:00Z`);
      const end = new Date(`${period.periodEnd}T23:59:59Z`);
      const slips: WorkforcePayslip[] = [];

      for (const employee of employees) {
        const entries = await entryRepo.find({
          where: {
            organizationId,
            employeeId: employee.id,
            status: 'approved',
            clockIn: Between(start, end),
          },
        });
        const presentDays = new Set<string>();
        let overtimeMinutesTotal = 0;
        for (const entry of entries) {
          presentDays.add(new Date(entry.clockIn).toISOString().slice(0, 10));
          overtimeMinutesTotal += Number(entry.overtimeMinutes || 0);
        }
        const holidaysWorked = [...presentDays].filter((day) => holidaySet.has(day)).length;
        const attendedDays = presentDays.size + holidaysWorked;

        const leaves = await leaveRepo
          .createQueryBuilder('l')
          .where('l.organization_id = :organizationId', { organizationId })
          .andWhere('l.employee_id = :employeeId', { employeeId: employee.id })
          .andWhere('l.status = :status', { status: 'approved' })
          .andWhere('l.start_date <= :end', { end: period.periodEnd })
          .andWhere('l.end_date >= :start', { start: period.periodStart })
          .getMany();
        const paidLeaveDays = round2(
          leaves
            .filter((leave) => PAID_LEAVE_TYPES.includes(leave.leaveType))
            .reduce((sum, leave) => sum + Number(leave.chargeableDays || 0), 0),
        );

        const proration = prorateSalary({
          base_salary: Number(employee.baseSalary) || 0,
          working_days: workingDays,
          present_days: attendedDays,
          paid_leave_days: paidLeaveDays,
        });
        const standardMinutes = Math.max(1, Number(employee.standardMinutesPerDay) || 480);
        const perMinute = (Number(employee.baseSalary) || 0) / (workingDays * standardMinutes);
        const overtimePay = round2(perMinute * overtimeMinutesTotal * 1.5);
        const grossMonthly = round2(proration.gross + overtimePay);

        const payroll = computePayroll({
          gross_monthly: grossMonthly,
          pf_rate_pct: Number(employee.pfRatePct) ?? 12,
          professional_tax: Number(employee.professionalTax) || 0,
          lwf: Number(input.lwf) || 0,
          annual_taxable: grossMonthly * 12,
          use_progressive_tax: input.use_progressive_tax !== false,
        });
        if (overtimePay > 0) {
          payroll.earnings.push({
            code: 'OT',
            label: 'Overtime pay',
            kind: 'earning',
            amount: overtimePay,
          });
        }
        const attendance = attendanceScore({
          present_days: attendedDays,
          working_days: workingDays,
          paid_leave_days: paidLeaveDays,
          overtime_minutes: overtimeMinutesTotal,
        });

        slips.push(
          slipRepo.create({
            organizationId,
            periodId,
            employeeId: employee.id,
            payslipNumber: await this.nextNumber(
              slipRepo as unknown as Repository<any>,
              organizationId,
              'payslip_number',
              'PS',
            ),
            employeeName: employee.fullName,
            workingDays,
            presentDays: round2(attendedDays),
            paidLeaveDays,
            unpaidDays: proration.unpaid_days,
            overtimeMinutes: overtimeMinutesTotal,
            grossSalary: grossMonthly,
            components: [...payroll.earnings, ...payroll.deductions],
            totalDeductions: payroll.total_deductions,
            netSalary: payroll.net,
            attendanceScore: attendance.score,
            status: 'draft',
          }),
        );
      }

      const savedSlips = await slipRepo.save(slips);
      const grossTotal = round2(savedSlips.reduce((sum, slip) => sum + Number(slip.grossSalary), 0));
      const deductionTotal = round2(
        savedSlips.reduce((sum, slip) => sum + Number(slip.totalDeductions), 0),
      );
      const netTotal = round2(savedSlips.reduce((sum, slip) => sum + Number(slip.netSalary), 0));
      period.status = 'calculated';
      period.employeeCount = savedSlips.length;
      period.grossTotal = grossTotal;
      period.deductionTotal = deductionTotal;
      period.netTotal = netTotal;
      period.workingDays = workingDays;
      period.calculatedAt = new Date();
      const savedPeriod = await periodRepo.save(period);
      return { period: savedPeriod, payslips: savedSlips };
    });

    await this.log(actor, 'workforce.payroll.calculated', 'workforce_payroll_period', periodId, {
      employee_count: result.period.employeeCount,
      net_total: result.period.netTotal,
    });
    await this.emit(organizationId, 'workforce.payroll.calculated', {
      period_id: periodId,
      employee_count: result.period.employeeCount,
    });
    return result;
  }

  async setPeriodStatus(userId: string, organizationId: string, id: string, status: string) {
    const actor = this.actor(userId, organizationId);
    const period = await this.periods.findOne({ where: { id, organizationId } });
    if (!period) throw new NotFoundException('Payroll period not found');
    const transitions: Record<string, string[]> = {
      draft: [],
      calculated: ['draft'],
      approved: ['calculated'],
      paid: ['approved'],
      locked: ['approved', 'paid'],
    };
    if (!transitions[status]?.includes(period.status)) {
      throw new BadRequestException(`Cannot move payroll period from ${period.status} to ${status}`);
    }
    if (period.employeeCount === 0 && ['approved', 'paid', 'locked'].includes(status)) {
      throw new BadRequestException('An empty payroll period cannot be approved or paid');
    }
    period.status = status as any;
    if (status === 'approved') {
      period.approvedBy = actor.id;
      period.approvedAt = new Date();
    }
    if (status === 'paid') period.paidAt = new Date();
    const saved = await this.periods.save(period);

    if (['approved', 'paid', 'locked'].includes(status)) {
      const slips = await this.payslips.find({ where: { organizationId, periodId: id } });
      for (const slip of slips) {
        slip.status = status === 'approved' ? 'approved' : 'paid';
        await this.payslips.save(slip);
      }
    }
    await this.log(actor, 'workforce.payroll.status_changed', 'workforce_payroll_period', id, { status });
    await this.emit(organizationId, 'workforce.payroll.status_changed', { period_id: id, status });
    return saved;
  }

  async listPeriods(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number },
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.periods
      .createQueryBuilder('p')
      .where('p.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') qb.andWhere('p.status = :status', { status: filters.status });
    const [items, total] = await qb
      .orderBy('p.period_start', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async listPayslips(
    organizationId: string,
    filters: { periodId?: string; employeeId?: string; page?: number; limit?: number },
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.payslips
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId });
    if (filters.periodId) qb.andWhere('s.period_id = :periodId', { periodId: filters.periodId });
    if (filters.employeeId) qb.andWhere('s.employee_id = :employeeId', { employeeId: filters.employeeId });
    const [items, total] = await qb
      .orderBy('s.payslip_number', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getDashboardStats(organizationId: string) {
    const [activeEmployees, submittedLeaves, draftEntries, calculatedPeriods] = await Promise.all([
      this.employees.count({ where: { organizationId, status: 'active' } }),
      this.leaves.count({ where: { organizationId, status: 'submitted' } }),
      this.entries.count({ where: { organizationId, status: 'draft' } }),
      this.periods.count({ where: { organizationId, status: 'calculated' } }),
    ]);
    const latestPeriod = await this.periods.findOne({
      where: { organizationId },
      order: { periodStart: 'DESC' },
    });
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const monthMinutes = await this.entries
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere('e.status = :status', { status: 'approved' })
      .andWhere('e.clock_in >= :from', { from: monthStart })
      .select('COALESCE(SUM(e.work_minutes), 0)', 'minutes')
      .getRawOne<{ minutes: string }>();
    return {
      active_employees: activeEmployees,
      pending_leave_requests: submittedLeaves,
      pending_time_entries: draftEntries,
      calculated_periods: calculatedPeriods,
      month_work_hours: round2(Number(monthMinutes?.minutes || 0) / 60),
      latest_period: latestPeriod || null,
    };
  }
}
