import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { User } from '../iam/entities/user.entity';
import {
  optionalDate,
  optionalUuid,
  parsePagination,
  pickDefined,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import {
  TravelRequest,
  TravelRequestStatus,
  TravelBooking,
  TravelBookingType,
  TravelBookingStatus,
  TravelPolicy,
  TravelPolicyCategory,
  TravelPolicyLimitPeriod,
  PerDiemRate,
  TravelExpenseClaim,
  TravelClaimStatus,
  TravelExpenseItem,
  TravelExpenseCategory,
  TravelExpensePolicyFlag,
} from './entities';
import { TravelRequestSummary, TravelExpenseClaimSummary } from './dto';

function round2(value: number): number {
  return Number(Number(value || 0).toFixed(2));
}

function toDateOnly(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  const date = optionalDate(value, field);
  return date ? date.toISOString().slice(0, 10) : null;
}

function actorName(actor: any): string {
  return (
    [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
    actor?.email ||
    'Workspace member'
  );
}

@Injectable()
export class TravelService {
  private readonly logger = new Logger(TravelService.name);

  constructor(
    @InjectRepository(TravelRequest)
    private readonly requestRepo: Repository<TravelRequest>,
    @InjectRepository(TravelBooking)
    private readonly bookingRepo: Repository<TravelBooking>,
    @InjectRepository(TravelPolicy)
    private readonly policyRepo: Repository<TravelPolicy>,
    @InjectRepository(PerDiemRate)
    private readonly perDiemRepo: Repository<PerDiemRate>,
    @InjectRepository(TravelExpenseClaim)
    private readonly claimRepo: Repository<TravelExpenseClaim>,
    @InjectRepository(TravelExpenseItem)
    private readonly itemRepo: Repository<TravelExpenseItem>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async nextRequestNumber(orgId: string): Promise<string> {
    const count = await this.requestRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId })
      .getCount();
    return `TRV-REQ-${String(count + 1).padStart(5, '0')}`;
  }

  private async assertRequest(
    orgId: string,
    id: string,
  ): Promise<TravelRequest> {
    const request = await this.requestRepo.findOne({
      where: { id, organizationId: orgId },
    });
    if (!request) throw new NotFoundException('Travel request not found');
    return request;
  }

  async listRequests(orgId: string, filters: any = {}) {
    const window = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 50, maxLimit: 200 },
    );
    const qb = this.requestRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId });
    if (filters.status && Object.values(TravelRequestStatus).includes(filters.status as TravelRequestStatus)) {
      qb.andWhere('r.status = :status', { status: filters.status });
    }
    if (filters.employee_id) {
      qb.andWhere('r.employee_id = :employeeId', { employeeId: filters.employee_id });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(r.request_number) LIKE :term OR LOWER(r.employee_name) LIKE :term OR LOWER(r.destination_city) LIKE :term OR LOWER(r.purpose) LIKE :term)',
        { term },
      );
    }
    const [items, total] = await qb
      .orderBy('r.created_at', 'DESC')
      .skip(window.skip)
      .take(window.take)
      .getManyAndCount();
    return { items, total, page: window.page, limit: window.limit, total_pages: Math.max(1, Math.ceil(total / window.limit)) };
  }

  async createRequest(actor: any, body: any): Promise<TravelRequest> {
    const orgId = actor.organization_id;
    requireFields(body, ['destination_city', 'trip_start', 'trip_end', 'purpose']);
    const { employee_id, employee_name } = await this.resolveEmployee(actor, body.employee_id ?? null);
    const tripStart = toDateOnly(body.trip_start, 'trip_start');
    const tripEnd = toDateOnly(body.trip_end, 'trip_end');
    if (!tripStart || !tripEnd) throw new BadRequestException('trip_start and trip_end are required');
    const start = new Date(tripStart);
    const end = new Date(tripEnd);
    if (end.getTime() < start.getTime()) throw new BadRequestException('trip_end must be after trip_start');
    const estimatedBudget = round2(requireNumber(body.estimated_budget, 'estimated_budget', { min: 0 }) || 0);
    const request = this.requestRepo.create({
      organizationId: orgId,
      requestNumber: await this.nextRequestNumber(orgId),
      employeeId: employee_id || actor.id,
      employeeName: employee_name || actorName(actor),
      destinationCity: requireString(body.destination_city, 'destination_city', { max: 100 })!,
      destinationCountry: requireString(body.destination_country, 'destination_country', { max: 100 }) || '',
      purpose: requireString(body.purpose, 'purpose', { max: 1000 })!,
      tripStart,
      tripEnd,
      estimatedBudget,
      currency: (requireString(body.currency, 'currency', { max: 10 }) || 'INR').toUpperCase(),
      status: 'draft',
      createdBy: actor.id,
    });
    const saved = await this.requestRepo.save(request);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'travel.request_create',
      resource_type: 'travel_request',
      resource_id: saved.id,
      metadata: { request_number: saved.requestNumber, destination: saved.destinationCity },
    });
    await this.webhooks?.dispatchEvent(orgId, 'travel.request_created', {
      request_id: saved.id,
      request_number: saved.requestNumber,
      employee_id: saved.employeeId,
    });
    return saved;
  }

  async submitRequest(actor: any, id: string): Promise<TravelRequest> {
    const orgId = actor.organization_id;
    const request = await this.assertRequest(orgId, id);
    if (request.status !== 'draft') throw new ConflictException('Only draft requests can be submitted');
    request.status = 'submitted';
    request.submittedAt = new Date();
    const saved = await this.requestRepo.save(request);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'travel.request_submit',
      resource_type: 'travel_request',
      resource_id: saved.id,
      metadata: { request_number: saved.requestNumber },
    });
    await this.webhooks?.dispatchEvent(orgId, 'travel.request_submitted', {
      request_id: saved.id,
      request_number: saved.requestNumber,
      employee_id: saved.employeeId,
    });
    return saved;
  }

  async reviewRequest(
    actor: any,
    id: string,
    body: { action: 'approve' | 'reject'; notes?: string; rejection_reason?: string },
  ): Promise<TravelRequest> {
    const orgId = actor.organization_id;
    const request = await this.assertRequest(orgId, id);
    if (!['submitted', 'under_review'].includes(request.status)) {
      throw new ConflictException('Only submitted requests can be reviewed');
    }
    const action = requireEnum(body.action, 'action', ['approve', 'reject']);
    if (action === 'approve') {
      request.status = 'approved';
      request.approvedBy = actor.id || null;
      request.approvedByName = actorName(actor);
      request.approvedAt = new Date();
    } else {
      request.status = 'rejected';
      request.rejectionReason = requireString(body.rejection_reason, 'rejection_reason', { min: 3, max: 1000 })!;
    }
    const saved = await this.requestRepo.save(request);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: `travel.request_${action}`,
      resource_type: 'travel_request',
      resource_id: saved.id,
      metadata: { request_number: saved.requestNumber },
    });
    await this.webhooks?.dispatchEvent(orgId, `travel.request_${action}`, {
      request_id: saved.id,
      request_number: saved.requestNumber,
      employee_id: saved.employeeId,
    });
    return saved;
  }

  async cancelRequest(actor: any, id: string): Promise<TravelRequest> {
    const orgId = actor.organization_id;
    const request = await this.assertRequest(orgId, id);
    if (!['draft', 'submitted', 'rejected'].includes(request.status)) {
      throw new ConflictException('This request cannot be cancelled');
    }
    request.status = 'cancelled';
    const saved = await this.requestRepo.save(request);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'travel.request_cancel',
      resource_type: 'travel_request',
      resource_id: saved.id,
      metadata: { request_number: saved.requestNumber },
    });
    await this.webhooks?.dispatchEvent(orgId, 'travel.request_cancelled', {
      request_id: saved.id,
      request_number: saved.requestNumber,
    });
    return saved;
  }

  private async resolveEmployee(
    actor: any,
    employee_id: string | null,
  ): Promise<{ employee_id: string | null; employee_name: string }> {
    if (!employee_id) return { employee_id: null, employee_name: actorName(actor) };
    optionalUuid(employee_id, 'employee_id');
    const user = await this.userRepo.findOne({ where: { id: employee_id } });
    if (!user || user.organization_id !== actor.organization_id) {
      throw new BadRequestException('employee_id must be a workspace member');
    }
    return { employee_id: user.id, employee_name: [user.first_name, user.last_name].filter(Boolean).join(' ') };
  }

  async getSummary(orgId: string): Promise<TravelRequestSummary> {
    const requests = await this.requestRepo.find({ where: { organizationId: orgId } });
    const counts: Record<TravelRequestStatus, number> = { draft: 0, submitted: 0, approved: 0, rejected: 0, cancelled: 0, completed: 0 };
    let totalBudget = 0;
    let pendingApproval = 0;
    for (const r of requests) {
      counts[r.status] = (counts[r.status] || 0) + 1;
      totalBudget += Number(r.estimatedBudget || 0);
      if (r.status === 'submitted') pendingApproval += 1;
    }
    return {
      total: requests.length,
      draft: counts.draft,
      submitted: counts.submitted,
      approved: counts.approved,
      rejected: counts.rejected,
      cancelled: counts.cancelled,
      completed: counts.completed,
      total_budget: round2(totalBudget),
      pending_approval: pendingApproval,
    };
  }

  async getRequestDetail(orgId: string, id: string) {
    const request = await this.assertRequest(orgId, id);
    const bookings = await this.bookingRepo.find({
      where: { organizationId: orgId, travelRequestId: id },
      order: { bookingDate: 'DESC' },
    });
    return { request, bookings };
  }

  // ------------------------------------------------------------------ bookings

  private async nextBookingNumber(orgId: string): Promise<string> {
    const count = await this.bookingRepo
      .createQueryBuilder('b')
      .where('b.organization_id = :orgId', { orgId })
      .getCount();
    return `TRV-BKG-${String(count + 1).padStart(5, '0')}`;
  }

  async listBookings(orgId: string, filters: any = {}) {
    const window = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 50, maxLimit: 200 },
    );
    const qb = this.bookingRepo
      .createQueryBuilder('b')
      .where('b.organization_id = :orgId', { orgId });
    if (filters.travel_request_id) {
      qb.andWhere('b.travel_request_id = :travelRequestId', {
        travelRequestId: filters.travel_request_id,
      });
    }
    if (filters.booking_type && Object.values(TravelBookingType).includes(filters.booking_type as TravelBookingType)) {
      qb.andWhere('b.booking_type = :bookingType', { bookingType: filters.booking_type });
    }
    if (filters.booking_status && Object.values(TravelBookingStatus).includes(filters.booking_status as TravelBookingStatus)) {
      qb.andWhere('b.booking_status = :bookingStatus', { bookingStatus: filters.booking_status });
    }
    const [items, total] = await qb
      .orderBy('b.booking_date', 'DESC')
      .skip(window.skip)
      .take(window.take)
      .getManyAndCount();
    return { items, total, page: window.page, limit: window.limit, total_pages: Math.max(1, Math.ceil(total / window.limit)) };
  }

  async createBooking(actor: any, body: any): Promise<TravelBooking> {
    const orgId = actor.organization_id;
    requireFields(body, ['travel_request_id', 'booking_type', 'booking_reference', 'provider', 'amount']);
    const request = await this.assertRequest(orgId, body.travel_request_id);
    const bookingType = requireEnum(body.booking_type, 'booking_type', Object.values(TravelBookingType));
    const bookingStatus = requireEnum(body.booking_status || 'booked', 'booking_status', Object.values(TravelBookingStatus));
    const amount = round2(requireNumber(body.amount, 'amount', { min: 0.01 })!);
    const booking = this.bookingRepo.create({
      organizationId: orgId,
      travelRequestId: request.id,
      bookingType,
      bookingReference: requireString(body.booking_reference, 'booking_reference', { max: 100 })!,
      provider: requireString(body.provider, 'provider', { max: 150 })!,
      fromLocation: requireString(body.from_location, 'from_location', { max: 150 }) || '',
      toLocation: requireString(body.to_location, 'to_location', { max: 150 }) || '',
      departureDate: toDateOnly(body.departure_date, 'departure_date'),
      departureTime: requireString(body.departure_time, 'departure_time', { max: 10 }) || null,
      returnDate: toDateOnly(body.return_date, 'return_date'),
      returnTime: requireString(body.return_time, 'return_time', { max: 10 }) || null,
      amount,
      currency: (requireString(body.currency, 'currency', { max: 10 }) || request.currency).toUpperCase(),
      bookingStatus,
      bookingDate: new Date(),
      receiptFileUrl: requireString(body.receipt_file_url, 'receipt_file_url', { max: 500 }) || null,
      receiptFileName: requireString(body.receipt_file_name, 'receipt_file_name', { max: 300 }) || null,
      createdBy: actor.id,
    });
    const saved = await this.bookingRepo.save(booking);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'travel.booking_create',
      resource_type: 'travel_booking',
      resource_id: saved.id,
      metadata: { request_id: request.id, booking_type: saved.bookingType, amount: saved.amount },
    });
    await this.webhooks?.dispatchEvent(orgId, 'travel.booking_created', {
      booking_id: saved.id,
      request_id: request.id,
      booking_reference: saved.bookingReference,
    });
    return saved;
  }

  async removeBooking(actor: any, id: string): Promise<void> {
    const orgId = actor.organization_id;
    const booking = await this.bookingRepo.findOne({ where: { id, organizationId: orgId } });
    if (!booking) throw new NotFoundException('Travel booking not found');
    await this.bookingRepo.delete({ id, organizationId: orgId });
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'travel.booking_delete',
      resource_type: 'travel_booking',
      resource_id: id,
      metadata: { booking_reference: booking.bookingReference },
    });
  }

  // ------------------------------------------------------------------ policies

  private async nextPolicyNumber(orgId: string): Promise<string> {
    const count = await this.policyRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId })
      .getCount();
    return `TRV-POL-${String(count + 1).padStart(5, '0')}`;
  }

  async listPolicies(orgId: string, filters: { category?: string; is_active?: string; q?: string } = {}) {
    const qb = this.policyRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId });
    if (filters.category && Object.values(TravelPolicyCategory).includes(filters.category as TravelPolicyCategory)) {
      qb.andWhere('p.category = :category', { category: filters.category });
    }
    if (filters.is_active === 'true' || filters.is_active === 'false') {
      qb.andWhere('p.is_active = :active', { active: filters.is_active === 'true' });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere('(LOWER(p.policy_name) LIKE :term OR LOWER(p.category) LIKE :term)', { term });
    }
    return qb.orderBy('p.category', 'ASC').getMany();
  }

  async createPolicy(actor: any, body: any): Promise<TravelPolicy> {
    const orgId = actor.organization_id;
    requireFields(body, ['category', 'limit_amount']);
    const category = requireEnum(body.category, 'category', Object.values(TravelPolicyCategory));
    const existing = await this.policyRepo.findOne({ where: { organizationId: orgId, category } });
    if (existing) throw new ConflictException(`A policy for ${category} already exists; update it instead`);
    const policy = this.policyRepo.create({
      organizationId: orgId,
      policyNumber: await this.nextPolicyNumber(orgId),
      policyName: requireString(body.policy_name, 'policy_name', { max: 200 }) || category,
      category,
      limitAmount: round2(requireNumber(body.limit_amount, 'limit_amount', { required: true, min: 0, max: 1_000_000_000 })!),
      limitPeriod: requireEnum(body.limit_period || 'per_trip', 'limit_period', Object.values(TravelPolicyLimitPeriod)),
      currency: (requireString(body.currency, 'currency', { max: 10 }) || 'INR').toUpperCase(),
      requiresReceipt: body.requires_receipt !== false,
      autoApproveBelow: body.auto_approve_below !== undefined ? round2(requireNumber(body.auto_approve_below, 'auto_approve_below', { min: 0 })!) : null,
      isActive: body.is_active !== false,
      applicableRoutes: body.applicable_routes ? body.applicable_routes : null,
      notes: requireString(body.notes, 'notes', { max: 1000 }) || null,
    });
    const saved = await this.policyRepo.save(policy);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'travel.policy_create',
      resource_type: 'travel_policy',
      resource_id: saved.id,
      metadata: { category: saved.category, limit: saved.limitAmount },
    });
    await this.webhooks?.dispatchEvent(orgId, 'travel.policy_created', {
      policy_id: saved.id,
      category: saved.category,
      limit_amount: saved.limitAmount,
    });
    return saved;
  }

  async updatePolicy(actor: any, id: string, body: any): Promise<TravelPolicy> {
    const orgId = actor.organization_id;
    const policy = await this.assertPolicy(orgId, id);
    const patch: Record<string, any> = pickDefined(body, [
      'policy_name',
      'category',
      'limit_amount',
      'limit_period',
      'currency',
      'requires_receipt',
      'auto_approve_below',
      'is_active',
      'applicable_routes',
      'notes',
    ]);
    if (patch.category !== undefined) {
      policy.category = requireEnum(patch.category, 'category', Object.values(TravelPolicyCategory));
      if (policy.category !== policy.category) {
        // unreachable
      }
      const existing = await this.policyRepo.findOne({ where: { organizationId: orgId, category: policy.category } });
      if (existing && existing.id !== policy.id) throw new ConflictException(`A policy for ${policy.category} already exists`);
    }
    if (patch.policy_name !== undefined) policy.policyName = String(patch.policy_name);
    if (patch.limit_amount !== undefined) policy.limitAmount = round2(requireNumber(patch.limit_amount, 'limit_amount', { min: 0, max: 1_000_000_000 })!);
    if (patch.limit_period !== undefined) policy.limitPeriod = requireEnum(patch.limit_period, 'limit_period', Object.values(TravelPolicyLimitPeriod));
    if (patch.currency !== undefined) policy.currency = String(patch.currency || 'INR').toUpperCase().slice(0, 10);
    if (patch.requires_receipt !== undefined) policy.requiresReceipt = Boolean(patch.requires_receipt);
    if (patch.auto_approve_below !== undefined) policy.autoApproveBelow = patch.auto_approve_below !== null ? round2(requireNumber(patch.auto_approve_below, 'auto_approve_below', { min: 0 })!) : null;
    if (patch.is_active !== undefined) policy.isActive = Boolean(patch.is_active);
    if (patch.applicable_routes !== undefined) policy.applicableRoutes = patch.applicable_routes;
    if (patch.notes !== undefined) policy.notes = patch.notes;
    const saved = await this.policyRepo.save(policy);
    await this.auditService.log({ organization_id: orgId, actor_user_id: actor.id, action: 'travel.policy_update', resource_type: 'travel_policy', resource_id: saved.id, metadata: { fields: Object.keys(patch) } });
    await this.webhooks?.dispatchEvent(orgId, 'travel.policy_updated', { policy_id: saved.id, category: saved.category });
    return saved;
  }

  private async assertPolicy(orgId: string, id: string): Promise<TravelPolicy> {
    const policy = await this.policyRepo.findOne({ where: { id, organizationId: orgId } });
    if (!policy) throw new NotFoundException('Travel policy not found');
    return policy;
  }

  async removePolicy(actor: any, id: string): Promise<void> {
    const orgId = actor.organization_id;
    const policy = await this.assertPolicy(orgId, id);
    await this.policyRepo.delete({ id, organizationId: orgId });
    await this.auditService.log({ organization_id: orgId, actor_user_id: actor.id, action: 'travel.policy_delete', resource_type: 'travel_policy', resource_id: id, metadata: { category: policy.category } });
  }

  // ------------------------------------------------------------------ per diem rates

  async listPerDiemRates(orgId: string, filters: { location?: string; is_active?: string } = {}) {
    const qb = this.perDiemRepo.createQueryBuilder('p').where('p.organization_id = :orgId', { orgId });
    if (filters.location) qb.andWhere('p.location ILIKE :location', { location: `%${filters.location}%` });
    if (filters.is_active === 'true' || filters.is_active === 'false') qb.andWhere('p.is_active = :active', { active: filters.is_active === 'true' });
    return qb.orderBy('p.location', 'ASC').getMany();
  }

  async createPerDiemRate(actor: any, body: any): Promise<PerDiemRate> {
    const orgId = actor.organization_id;
    requireFields(body, ['location', 'country', 'daily_amount', 'effective_from']);
    const rate = this.perDiemRepo.create({
      organizationId: orgId,
      location: requireString(body.location, 'location', { max: 100 })!,
      country: requireString(body.country, 'country', { max: 100 })!,
      currency: (requireString(body.currency, 'currency', { max: 10 }) || 'INR').toUpperCase(),
      dailyAmount: round2(requireNumber(body.daily_amount, 'daily_amount', { required: true, min: 0 })!),
      effectiveFrom: toDateOnly(body.effective_from, 'effective_from')!,
      effectiveTo: toDateOnly(body.effective_to, 'effective_to'),
      isActive: body.is_active !== false,
    });
    const saved = await this.perDiemRepo.save(rate);
    await this.auditService.log({ organization_id: orgId, actor_user_id: actor.id, action: 'travel.per_diem_create', resource_type: 'per_diem_rate', resource_id: saved.id, metadata: { location: saved.location, daily_amount: saved.dailyAmount } });
    return saved;
  }

  async removePerDiemRate(actor: any, id: string): Promise<void> {
    const orgId = actor.organization_id;
    const rate = await this.perDiemRepo.findOne({ where: { id, organizationId: orgId } });
    if (!rate) throw new NotFoundException('Per diem rate not found');
    await this.perDiemRepo.delete({ id, organizationId: orgId });
    await this.auditService.log({ organization_id: orgId, actor_user_id: actor.id, action: 'travel.per_diem_delete', resource_type: 'per_diem_rate', resource_id: id });
  }

  // ------------------------------------------------------------------ expense claims

  private async nextClaimNumber(orgId: string): Promise<string> {
    const count = await this.claimRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId })
      .getCount();
    return `TRV-CLM-${String(count + 1).padStart(5, '0')}`;
  }

  async listClaims(orgId: string, filters: any = {}) {
    const window = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 50, maxLimit: 200 },
    );
    const qb = this.claimRepo.createQueryBuilder('c').where('c.organization_id = :orgId', { orgId });
    if (filters.claim_status && Object.values(TravelClaimStatus).includes(filters.claim_status as TravelClaimStatus)) {
      qb.andWhere('c.claim_status = :claimStatus', { claimStatus: filters.claim_status });
    }
    if (filters.employee_id) qb.andWhere('c.employee_id = :employeeId', { employeeId: filters.employee_id });
    const [items, total] = await qb
      .orderBy('c.created_at', 'DESC')
      .skip(window.skip)
      .take(window.take)
      .getManyAndCount();
    return { items, total, page: window.page, limit: window.limit, total_pages: Math.max(1, Math.ceil(total / window.limit)) };
  }

  async createClaim(actor: any, body: any): Promise<TravelExpenseClaim> {
    const orgId = actor.organization_id;
    requireFields(body, ['employee_id']);
    const { employee_id, employee_name } = await this.resolveEmployee(actor, body.employee_id);
    const claim = this.claimRepo.create({
      organizationId: orgId,
      claimNumber: await this.nextClaimNumber(orgId),
      travelRequestId: body.travel_request_id ?? null,
      employeeId: employee_id,
      employeeName: employee_name,
      tripStart: toDateOnly(body.trip_start, 'trip_start'),
      tripEnd: toDateOnly(body.trip_end, 'trip_end'),
      totalAmount: 0,
      currency: (requireString(body.currency, 'currency', { max: 10 }) || 'INR').toUpperCase(),
      claimStatus: 'draft',
      createdBy: actor.id,
    });
    const saved = await this.claimRepo.save(claim);
    await this.auditService.log({ organization_id: orgId, actor_user_id: actor.id, action: 'travel.claim_create', resource_type: 'travel_expense_claim', resource_id: saved.id, metadata: { claim_number: saved.claimNumber } });
    await this.webhooks?.dispatchEvent(orgId, 'travel.claim_created', { claim_id: saved.id, claim_number: saved.claimNumber, employee_id: saved.employeeId });
    return saved;
  }

  async addClaimItem(actor: any, claim_id: string, body: any): Promise<TravelExpenseItem> {
    const orgId = actor.organization_id;
    const claim = await this.assertClaim(orgId, claim_id);
    if (claim.claimStatus !== 'draft') throw new ConflictException('Items can only be added to draft claims');
    requireFields(body, ['category', 'amount']);
    const category = requireEnum(body.category, 'category', Object.values(TravelExpenseCategory));
    const policyFlag = await this.checkTravelPolicy(orgId, claim.employeeId, category, round2(requireNumber(body.amount, 'amount', { min: 0.01 })!), toDateOnly(body.spent_at, 'spent_at'));
    const item = this.itemRepo.create({
      organizationId: orgId,
      claimId: claim.id,
      category,
      description: requireString(body.description, 'description', { max: 300 })!,
      merchant: requireString(body.merchant, 'merchant', { max: 200 }) || '',
      spentAt: toDateOnly(body.spent_at, 'spent_at')!,
      amount: round2(requireNumber(body.amount, 'amount', { min: 0.01 })!),
      currency: (requireString(body.currency, 'currency', { max: 10 }) || claim.currency).toUpperCase(),
      policyFlag,
      policyLimitAmount: null,
      receiptFileUrl: requireString(body.receipt_file_url, 'receipt_file_url', { max: 500 }) || null,
      receiptFileName: requireString(body.receipt_file_name, 'receipt_file_name', { max: 300 }) || null,
      receiptMimeType: requireString(body.receipt_mime_type, 'receipt_mime_type', { max: 100 }) || null,
      notes: requireString(body.notes, 'notes', { max: 1000 }) || null,
    });
    const saved = await this.itemRepo.save(item);
    const items = await this.itemRepo.find({ where: { organizationId: orgId, claimId: claim.id } });
    claim.totalAmount = round2(items.reduce((s, i) => s + Number(i.amount || 0), 0));
    await this.claimRepo.save(claim);
    await this.auditService.log({ organization_id: orgId, actor_user_id: actor.id, action: 'travel.claim_item_add', resource_type: 'travel_expense_item', resource_id: saved.id, metadata: { claim_id: claim.id, category, amount: saved.amount, policy_flag: saved.policyFlag } });
    return saved;
  }

  private async assertClaim(orgId: string, id: string): Promise<TravelExpenseClaim> {
    const claim = await this.claimRepo.findOne({ where: { id, organizationId: orgId } });
    if (!claim) throw new NotFoundException('Travel expense claim not found');
    return claim;
  }

  private async checkTravelPolicy(
    orgId: string,
    employeeId: string,
    category: TravelExpenseCategory,
    amount: number,
    spentAt: string | null,
  ): Promise<TravelExpensePolicyFlag> {
    const policy = await this.policyRepo.findOne({ where: { organizationId: orgId, category: category as TravelPolicyCategory, isActive: true } });
    if (!policy) return 'within_policy';
    if (policy.limitPeriod === 'per_trip' && amount > policy.limitAmount) return 'over_limit';
    return 'within_policy';
  }

  async submitClaim(actor: any, id: string): Promise<TravelExpenseClaim> {
    const orgId = actor.organization_id;
    const claim = await this.assertClaim(orgId, id);
    if (claim.claimStatus !== 'draft') throw new ConflictException('Only draft claims can be submitted');
    if (claim.totalAmount === 0) throw new BadRequestException('A claim must have at least one item');
    claim.claimStatus = 'submitted';
    claim.submittedAt = new Date();
    const saved = await this.claimRepo.save(claim);
    await this.auditService.log({ organization_id: orgId, actor_user_id: actor.id, action: 'travel.claim_submit', resource_type: 'travel_expense_claim', resource_id: saved.id, metadata: { claim_number: saved.claimNumber } });
    await this.webhooks?.dispatchEvent(orgId, 'travel.claim_submitted', { claim_id: saved.id, claim_number: saved.claimNumber, total_amount: saved.totalAmount });
    return saved;
  }

  async reviewClaim(
    actor: any,
    id: string,
    body: { action: 'approve' | 'reject'; notes?: string; rejection_reason?: string },
  ): Promise<TravelExpenseClaim> {
    const orgId = actor.organization_id;
    const claim = await this.assertClaim(orgId, id);
    if (!['submitted', 'under_review'].includes(claim.claimStatus)) throw new ConflictException('Only submitted claims can be reviewed');
    const action = requireEnum(body.action, 'action', ['approve', 'reject']);
    if (action === 'approve') {
      claim.claimStatus = 'approved';
      claim.reviewedBy = actor.id || null;
      claim.reviewedByName = actorName(actor);
      claim.reviewedAt = new Date();
      claim.decisionNotes = requireString(body.notes, 'notes', { max: 1000 }) || null;
    } else {
      claim.claimStatus = 'rejected';
      claim.rejectionReason = requireString(body.rejection_reason, 'rejection_reason', { min: 3, max: 1000 })!;
    }
    const saved = await this.claimRepo.save(claim);
    await this.auditService.log({ organization_id: orgId, actor_user_id: actor.id, action: `travel.claim_${action}`, resource_type: 'travel_expense_claim', resource_id: saved.id, metadata: { claim_number: saved.claimNumber } });
    await this.webhooks?.dispatchEvent(orgId, `travel.claim_${action}`, { claim_id: saved.id, claim_number: saved.claimNumber });
    return saved;
  }

  async reimburseClaim(
    actor: any,
    id: string,
    body: { reimbursement_reference: string; payment_method: string },
  ): Promise<TravelExpenseClaim> {
    const orgId = actor.organization_id;
    const claim = await this.assertClaim(orgId, id);
    if (claim.claimStatus !== 'approved') throw new ConflictException('Only approved claims can be reimbursed');
    requireString(body.reimbursement_reference, 'reimbursement_reference', { min: 1, max: 120 });
    requireString(body.payment_method, 'payment_method', { min: 1, max: 40 });
    claim.claimStatus = 'reimbursed';
    claim.reimbursedAt = new Date();
    claim.reimbursementReference = body.reimbursement_reference;
    claim.paymentMethod = body.payment_method;
    const saved = await this.claimRepo.save(claim);
    await this.auditService.log({ organization_id: orgId, actor_user_id: actor.id, action: 'travel.claim_reimburse', resource_type: 'travel_expense_claim', resource_id: saved.id, metadata: { claim_number: saved.claimNumber, reference: body.reimbursement_reference } });
    return saved;
  }

  async cancelClaim(actor: any, id: string): Promise<TravelExpenseClaim> {
    const orgId = actor.organization_id;
    const claim = await this.assertClaim(orgId, id);
    if (!['draft', 'submitted', 'rejected'].includes(claim.claimStatus)) throw new ConflictException('This claim cannot be cancelled');
    claim.claimStatus = 'cancelled';
    const saved = await this.claimRepo.save(claim);
    await this.auditService.log({ organization_id: orgId, actor_user_id: actor.id, action: 'travel.claim_cancel', resource_type: 'travel_expense_claim', resource_id: saved.id, metadata: { claim_number: saved.claimNumber } });
    return saved;
  }

  async getClaimDetail(orgId: string, id: string) {
    const claim = await this.assertClaim(orgId, id);
    const items = await this.itemRepo.find({ where: { organizationId: orgId, claimId: id }, order: { createdAt: 'ASC' } });
    return { claim, items };
  }

  async getClaimSummary(orgId: string): Promise<TravelExpenseClaimSummary> {
    const [claims, items] = await Promise.all([
      this.claimRepo.find({ where: { organizationId: orgId } }),
      this.itemRepo.find({ where: { organizationId: orgId } }),
    ]);
    const counts: Record<TravelClaimStatus, number> = { draft: 0, submitted: 0, under_review: 0, approved: 0, reimbursed: 0, rejected: 0, cancelled: 0 };
    let totalAmount = 0;
    let reimbursedAmount = 0;
    for (const c of claims) {
      counts[c.claimStatus] = (counts[c.claimStatus] || 0) + 1;
      totalAmount += Number(c.totalAmount || 0);
      if (c.claimStatus === 'reimbursed') reimbursedAmount += Number(c.totalAmount || 0);
    }
    return {
      total: claims.length,
      draft: counts.draft,
      submitted: counts.submitted,
      under_review: counts.under_review,
      approved: counts.approved,
      reimbursed: counts.reimbursed,
      rejected: counts.rejected,
      cancelled: counts.cancelled,
      total_amount: round2(totalAmount),
      reimbursed_amount: round2(reimbursedAmount),
      pending_review: counts.submitted + counts.under_review,
    };
  }
}
