import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, IsNull, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { TimeEntry, TimeEntryStatus, TimeEntryType } from './entities/time-entry.entity';
import { Timesheet, TimesheetStatus } from './entities/timesheet.entity';
import { TimeOffRequest, TimeOffType, TimeOffStatus } from './entities/time-off-request.entity';
import {
  CreateTimeEntryDto,
  UpdateTimeEntryDto,
  ListTimeEntriesQuery,
  SubmitTimesheetDto,
  ApproveTimesheetDto,
  CreateTimeOffRequestDto,
  ApproveTimeOffDto,
  TimeTrackingStats,
  UserTimeSummary,
} from './dto';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';

@Injectable()
export class TimeTrackingService {
  private readonly logger = new Logger(TimeTrackingService.name);

  constructor(
    @InjectRepository(TimeEntry)
    private readonly entryRepo: Repository<TimeEntry>,
    @InjectRepository(Timesheet)
    private readonly timesheetRepo: Repository<Timesheet>,
    @InjectRepository(TimeOffRequest)
    private readonly timeOffRepo: Repository<TimeOffRequest>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== TIME ENTRIES ====================

  async createTimeEntry(
    organizationId: string,
    userId: string,
    data: CreateTimeEntryDto,
  ): Promise<TimeEntry> {
    const start = new Date(data.startTime);
    const end = data.endTime ? new Date(data.endTime) : null;

    if (end && end <= start) {
      throw new BadRequestException('End time must be after start time');
    }

    const breakMinutes = data.breakMinutes ?? 0;
    let hours = 0;
    if (end) {
      const diffMs = end.getTime() - start.getTime();
      hours = Math.round(((diffMs / (1000 * 60 * 60)) - breakMinutes / 60) * 100) / 100;
      if (hours < 0) hours = 0;
    }

    const entry = this.entryRepo.create({
      ...data,
      organizationId,
      createdById: userId,
      status: 'open',
      hours,
      type: data.type,
      entryDate: new Date(data.entryDate),
      startTime: start,
      endTime: end ?? undefined,
      breakMinutes,
    });

    const saved = await this.entryRepo.save(entry);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'time_entry.create',
      entityType: 'time_entries',
      entityId: saved.id,
      metadata: { userId: saved.userId, entryDate: saved.entryDate, hours: saved.hours, type: saved.type },
    });

    this.eventEmitter.emit('time.entry.created', {
      organizationId,
      entryId: saved.id,
      userId: saved.userId,
      hours: saved.hours,
    });

    return saved;
  }

  async clockIn(
    organizationId: string,
    userId: string,
    data: { projectCode?: string; taskCode?: string; description?: string; location?: string; ip?: string },
  ): Promise<TimeEntry> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const existingOpen = await this.entryRepo.findOne({
      where: { organizationId, userId, entryDate: today, endTime: IsNull(), status: 'open' },
    });
    if (existingOpen) {
      throw new ConflictException('User already has an open time entry for today');
    }

    return this.createTimeEntry(organizationId, userId, {
      userId,
      entryDate: today.toISOString().split('T')[0],
      startTime: new Date().toISOString(),
      type: 'regular',
      isClockIn: true,
      projectCode: data.projectCode,
      taskCode: data.taskCode,
      description: data.description,
      clockInLocation: data.location,
      clockInIp: data.ip,
    });
  }

  async clockOut(
    organizationId: string,
    userId: string,
    data: { location?: string; ip?: string },
  ): Promise<TimeEntry> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const entry = await this.entryRepo.findOne({
      where: { organizationId, userId, entryDate: today, endTime: IsNull(), status: 'open' },
    });
    if (!entry) {
      throw new NotFoundException('No open time entry found for today');
    }

    entry.endTime = new Date();
    const diffMs = entry.endTime.getTime() - entry.startTime.getTime();
    entry.hours = Math.round(((diffMs / (1000 * 60 * 60)) - (entry.breakMinutes / 60)) * 100) / 100;
    if (entry.hours < 0) entry.hours = 0;

    const saved = await this.entryRepo.save(entry);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'time_entry.clock_out',
      entityType: 'time_entries',
      entityId: saved.id,
      metadata: { hours: saved.hours },
    });

    this.eventEmitter.emit('time.entry.clocked_out', {
      organizationId,
      entryId: saved.id,
      userId: saved.userId,
      hours: saved.hours,
    });

    return saved;
  }

  async listTimeEntries(
    organizationId: string,
    query: ListTimeEntriesQuery,
  ): Promise<TimeEntry[]> {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 50, 100);
    const skip = (page - 1) * limit;

    const where: any = { organizationId };
    if (query.userId) where.userId = query.userId;
    if (query.status) where.status = query.status;
    if (query.type) where.type = query.type;
    if (query.fromDate || query.toDate) {
      where.entryDate = Between(
        query.fromDate ? new Date(query.fromDate) : new Date('2000-01-01'),
        query.toDate ? new Date(query.toDate) : new Date('2100-01-01'),
      );
    }

    const [entries, count] = await this.entryRepo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip,
      take: limit,
    });
    return entries;
  }

  async getTimeEntry(id: string, organizationId: string): Promise<TimeEntry> {
    const entry = await this.entryRepo.findOne({ where: { id, organizationId } });
    if (!entry) throw new NotFoundException('Time entry not found');
    return entry;
  }

  async updateTimeEntry(
    id: string,
    organizationId: string,
    userId: string,
    data: UpdateTimeEntryDto,
  ): Promise<TimeEntry> {
    const entry = await this.getTimeEntry(id, organizationId);

    if (data.startTime || data.endTime) {
      const start = data.startTime ? new Date(data.startTime) : entry.startTime;
      const end = data.endTime ? new Date(data.endTime) : entry.endTime;
      if (end && end <= start) {
        throw new BadRequestException('End time must be after start time');
      }
    }

    Object.assign(entry, data);
    if (data.startTime) entry.startTime = new Date(data.startTime);
    if (data.endTime) entry.endTime = new Date(data.endTime);

    if (entry.startTime && entry.endTime) {
      const diffMs = entry.endTime.getTime() - entry.startTime.getTime();
      entry.hours = Math.round(((diffMs / (1000 * 60 * 60)) - (entry.breakMinutes / 60)) * 100) / 100;
      if (entry.hours < 0) entry.hours = 0;
    }

    const saved = await this.entryRepo.save(entry);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'time_entry.update',
      entityType: 'time_entries',
      entityId: saved.id,
      metadata: { hours: saved.hours, status: saved.status },
    });

    return saved;
  }

  async submitTimeEntry(
    id: string,
    organizationId: string,
    userId: string,
  ): Promise<TimeEntry> {
    const entry = await this.getTimeEntry(id, organizationId);
    if (entry.status !== 'open') {
      throw new BadRequestException('Only open entries can be submitted');
    }
    entry.status = 'submitted';
    const saved = await this.entryRepo.save(entry);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'time_entry.submit',
      entityType: 'time_entries',
      entityId: saved.id,
    });

    this.eventEmitter.emit('time.entry.submitted', {
      organizationId,
      entryId: saved.id,
      userId: saved.userId,
    });

    return saved;
  }

  async approveTimeEntry(
    id: string,
    organizationId: string,
    approverId: string,
  ): Promise<TimeEntry> {
    const entry = await this.getTimeEntry(id, organizationId);
    if (entry.status !== 'submitted') {
      throw new BadRequestException('Only submitted entries can be approved');
    }
    entry.status = 'approved';
    entry.approvedById = approverId;
    entry.approvedAt = new Date();
    const saved = await this.entryRepo.save(entry);

    await this.auditService.log({
      organizationId,
      userId: approverId,
      action: 'time_entry.approve',
      entityType: 'time_entries',
      entityId: saved.id,
    });

    this.eventEmitter.emit('time.entry.approved', {
      organizationId,
      entryId: saved.id,
      userId: saved.userId,
    });

    return saved;
  }

  // ==================== TIMESHEETS ====================

  async listTimesheets(
    organizationId: string,
    filters: { status?: TimesheetStatus | 'all'; userId?: string; limit?: number } = {},
  ): Promise<Timesheet[]> {
    const limit = Math.min(200, Math.max(1, Number(filters.limit) || 100));
    return this.timesheetRepo.find({
      where: {
        organizationId,
        ...(filters.status && filters.status !== 'all' ? { status: filters.status } : {}),
        ...(filters.userId ? { userId: filters.userId } : {}),
      },
      order: { weekStart: 'DESC', createdAt: 'DESC' },
      take: limit,
    });
  }

  async submitTimesheet(
    organizationId: string,
    userId: string,
    data: SubmitTimesheetDto,
  ): Promise<Timesheet> {
    const weekStart = new Date(data.weekStart);
    weekStart.setHours(0, 0, 0, 0);
    const weekEnd = new Date(data.weekEnd);
    weekEnd.setHours(23, 59, 59, 999);

    const existing = await this.timesheetRepo.findOne({
      where: { organizationId, userId, weekStart },
    });
    if (existing) {
      throw new ConflictException('A timesheet already exists for this week');
    }

    const entries = await this.entryRepo.find({
      where: {
        organizationId,
        userId,
        entryDate: Between(weekStart, weekEnd),
        status: In(['submitted', 'approved']),
      },
    });

    let totalHours = 0;
    let regularHours = 0;
    let overtimeHours = 0;
    for (const e of entries) {
      totalHours += Number(e.hours);
      if (e.type === 'overtime') overtimeHours += Number(e.hours);
      else regularHours += Number(e.hours);
    }

    const timesheet = this.timesheetRepo.create({
      organizationId,
      userId,
      weekStart,
      weekEnd,
      totalHours,
      regularHours,
      overtimeHours,
      status: 'submitted',
      submittedAt: new Date(),
    });

    const saved = await this.timesheetRepo.save(timesheet);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'timesheet.submit',
      entityType: 'time_sheets',
      entityId: saved.id,
      metadata: { weekStart: saved.weekStart, totalHours: saved.totalHours },
    });

    this.eventEmitter.emit('timesheet.submitted', {
      organizationId,
      timesheetId: saved.id,
      userId: saved.userId,
      totalHours: saved.totalHours,
    });

    return saved;
  }

  async approveTimesheet(
    id: string,
    organizationId: string,
    approverId: string,
    data: ApproveTimesheetDto,
  ): Promise<Timesheet> {
    const timesheet = await this.timesheetRepo.findOne({
      where: { id, organizationId },
    });
    if (!timesheet) throw new NotFoundException('Timesheet not found');
    if (timesheet.status !== 'submitted') {
      throw new BadRequestException('Only submitted timesheets can be approved');
    }

    timesheet.status = 'approved';
    timesheet.approvedById = approverId;
    timesheet.approvedAt = new Date();
    const saved = await this.timesheetRepo.save(timesheet);

    await this.auditService.log({
      organizationId,
      userId: approverId,
      action: 'timesheet.approve',
      entityType: 'time_sheets',
      entityId: saved.id,
      metadata: { notes: data.notes },
    });

    this.eventEmitter.emit('timesheet.approved', {
      organizationId,
      timesheetId: saved.id,
      userId: saved.userId,
    });

    return saved;
  }

  // ==================== TIME OFF ====================

  async createTimeOffRequest(
    organizationId: string,
    userId: string,
    data: CreateTimeOffRequestDto,
  ): Promise<TimeOffRequest> {
    const start = new Date(data.startDate);
    const end = new Date(data.endDate);
    if (end < start) {
      throw new BadRequestException('End date must be after start date');
    }

    const requestNumber = `TO-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

    const request = this.timeOffRepo.create({
      ...data,
      organizationId,
      createdById: userId,
      requestNumber,
      status: 'pending',
      startDate: start,
      endDate: end,
    });

    const saved = await this.timeOffRepo.save(request);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'time_off_request.create',
      entityType: 'time_off_requests',
      entityId: saved.id,
      metadata: { requestNumber: saved.requestNumber, type: saved.type, totalDays: saved.totalDays },
    });

    this.eventEmitter.emit('time_off_request.created', {
      organizationId,
      requestId: saved.id,
      requestNumber: saved.requestNumber,
      userId: saved.userId,
    });

    return saved;
  }

  async listTimeOffRequests(organizationId: string): Promise<TimeOffRequest[]> {
    return this.timeOffRepo.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async approveTimeOffRequest(
    id: string,
    organizationId: string,
    reviewerId: string,
    data: ApproveTimeOffDto,
  ): Promise<TimeOffRequest> {
    const request = await this.timeOffRepo.findOne({
      where: { id, organizationId },
    });
    if (!request) throw new NotFoundException('Time off request not found');
    if (request.status !== 'pending') {
      throw new BadRequestException('Only pending requests can be reviewed');
    }

    request.status = data.status;
    request.reviewedById = reviewerId;
    request.reviewedAt = new Date();
    request.reviewerComments = data.comments;
    const saved = await this.timeOffRepo.save(request);

    await this.auditService.log({
      organizationId,
      userId: reviewerId,
      action: 'time_off_request.review',
      entityType: 'time_off_requests',
      entityId: saved.id,
      metadata: { status: saved.status, comments: data.comments },
    });

    this.eventEmitter.emit('time_off_request.reviewed', {
      organizationId,
      requestId: saved.id,
      userId: saved.userId,
      status: saved.status,
    });

    return saved;
  }

  // ==================== STATS ====================

  async getStats(organizationId: string): Promise<TimeTrackingStats> {
    const entries = await this.entryRepo.find({ where: { organizationId } });

    let totalHours = 0;
    let regularHours = 0;
    let overtimeHours = 0;
    const byStatus: Record<string, number> = {};
    const byType: Record<string, number> = {};
    let pending = 0;
    let approved = 0;
    let rejected = 0;

    for (const e of entries) {
      totalHours += Number(e.hours);
      byStatus[e.status] = (byStatus[e.status] ?? 0) + 1;
      byType[e.type] = (byType[e.type] ?? 0) + 1;
      if (e.type === 'overtime') overtimeHours += Number(e.hours);
      else regularHours += Number(e.hours);
      if (e.status === 'submitted' || e.status === 'draft') pending++;
      else if (e.status === 'approved') approved++;
      else if (e.status === 'rejected') rejected++;
    }

    return {
      totalEntries: entries.length,
      totalHours,
      regularHours,
      overtimeHours,
      pendingEntries: pending,
      approvedEntries: approved,
      rejectedEntries: rejected,
      byStatus,
      byType,
    };
  }

  async getUserSummaries(organizationId: string): Promise<UserTimeSummary[]> {
    const entries = await this.entryRepo.find({ where: { organizationId } });
    const users = await this.userRepo.find({ where: { organizationId } });

    const map = new Map<string, UserTimeSummary>();
    for (const u of users) {
      map.set(u.id, {
        userId: u.id,
        userName: `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim() || u.email,
        totalHours: 0,
        regularHours: 0,
        overtimeHours: 0,
        entryCount: 0,
      });
    }

    for (const e of entries) {
      const summary = map.get(e.userId);
      if (!summary) continue;
      summary.totalHours += Number(e.hours);
      summary.entryCount++;
      if (e.type === 'overtime') summary.overtimeHours += Number(e.hours);
      else summary.regularHours += Number(e.hours);
    }

    return Array.from(map.values());
  }
}
