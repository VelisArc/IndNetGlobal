import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In, LessThan, MoreThan } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  CustomerProfile,
  CustomerSegment,
  CustomerTier,
} from './entities/customer-profile.entity';
import { CustomerEvent, CustomerEventType } from './entities/customer-event.entity';
import { CustomerSegmentEntity, SegmentType } from './entities/customer-segment.entity';
import { SegmentMembership } from './entities/segment-membership.entity';

export interface CreateCustomerProfileDto {
  customer_code: string;
  external_id?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  company?: string;
  tier?: CustomerTier;
  lifecycle_stage?: string;
  metadata?: Record<string, any>;
  tags?: string[];
  address?: Record<string, any>;
  preferences?: Record<string, any>;
}

export interface UpdateCustomerProfileDto {
  external_id?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  company?: string;
  tier?: CustomerTier;
  lifecycle_stage?: string;
  notes?: string;
  metadata?: Record<string, any>;
  tags?: string[];
  address?: Record<string, any>;
  preferences?: Record<string, any>;
}

export interface TrackEventDto {
  customer_profile_id: string;
  event_type: CustomerEventType;
  event_name: string;
  event_data?: Record<string, any>;
  source?: string;
  source_id?: string;
  value?: number;
  currency?: string;
  ip_address?: string;
  user_agent?: string;
  session_id?: string;
}

export interface CreateSegmentDto {
  name: string;
  description?: string;
  segment_type: SegmentType;
  criteria: Record<string, any>;
}

export interface CustomerListQuery {
  page?: number;
  limit?: number;
  segment?: string;
  tier?: CustomerTier;
  search?: string;
  min_churn_risk?: number;
  max_churn_risk?: number;
  min_clv?: number;
  max_clv?: number;
}

export interface CustomerStats {
  total_customers: number;
  by_segment: Record<string, number>;
  by_tier: Record<string, number>;
  total_spend: number;
  avg_clv: number;
  avg_churn_risk: number;
  new_this_month: number;
  at_risk_count: number;
}

@Injectable()
export class CustomerDataPlatformService {
  private readonly logger = new Logger(CustomerDataPlatformService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(CustomerProfile)
    private readonly customerRepo: Repository<CustomerProfile>,
    @InjectRepository(CustomerEvent)
    private readonly eventRepo: Repository<CustomerEvent>,
    @InjectRepository(CustomerSegmentEntity)
    private readonly segmentRepo: Repository<CustomerSegmentEntity>,
    @InjectRepository(SegmentMembership)
    private readonly membershipRepo: Repository<SegmentMembership>,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================
  // Customer Profile CRUD
  // ============================================================

  async createCustomerProfile(
    orgId: string,
    dto: CreateCustomerProfileDto,
    actorId?: string,
  ): Promise<CustomerProfile> {
    const existing = await this.customerRepo.findOne({
      where: { organization_id: orgId, customer_code: dto.customer_code },
    });
    if (existing) {
      throw new BadRequestException(
        `Customer code ${dto.customer_code} already exists`,
      );
    }

    const profile = this.customerRepo.create({
      ...dto,
      organization_id: orgId,
      segment: dto.tier === CustomerTier.PLATINUM ? CustomerSegment.CHAMPIONS : CustomerSegment.NEW,
      tier: dto.tier || CustomerTier.BRONZE,
      lifecycle_stage: dto.lifecycle_stage || 'prospect',
      total_spend: 0,
      order_count: 0,
      avg_order_value: 0,
      customer_lifetime_value: 0,
      churn_risk_score: 0,
      total_orders: 0,
      total_returned: 0,
      tags: dto.tags || [],
      metadata: dto.metadata || {},
      preferences: dto.preferences || {},
      address: dto.address || null,
    } as any);

    const saved: CustomerProfile = await this.customerRepo.save(profile) as unknown as CustomerProfile;

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'cdp.customer.create',
      resource_type: 'customer_profile',
      resource_id: saved.id,
      metadata: { customer_code: dto.customer_code },
    });

    return saved as CustomerProfile;
  }

  async getCustomerProfile(
    orgId: string,
    id: string,
  ): Promise<CustomerProfile> {
    const profile = await this.customerRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!profile) throw new NotFoundException('Customer profile not found');
    return profile;
  }

  async getCustomerProfileByCode(
    orgId: string,
    customer_code: string,
  ): Promise<CustomerProfile> {
    const profile = await this.customerRepo.findOne({
      where: { organization_id: orgId, customer_code: customer_code },
    });
    if (!profile) throw new NotFoundException('Customer profile not found');
    return profile;
  }

  async listCustomerProfiles(
    orgId: string,
    query: CustomerListQuery = {},
  ): Promise<{ customers: CustomerProfile[]; total: number }> {
    const page = query.page || 1;
    const limit = Math.min(query.limit || 20, 100);
    const skip = (page - 1) * limit;

    const where: any = { organization_id: orgId };
    if (query.segment) where.segment = query.segment;
    if (query.tier) where.tier = query.tier;
    if (query.min_churn_risk !== undefined)
      where.churn_risk_score = MoreThan(query.min_churn_risk);
    if (query.max_churn_risk !== undefined)
      where.churn_risk_score = LessThan(query.max_churn_risk);

    const [customers, total] = await this.customerRepo.findAndCount({
      where,
      order: { updated_at: 'DESC' },
      skip,
      take: limit,
    });

    if (query.search) {
      const searchResults = await this.customerRepo
        .createQueryBuilder('c')
        .where('c.organization_id = :orgId', { orgId })
        .andWhere(
          '(c.first_name ILIKE :search OR c.last_name ILIKE :search OR c.email ILIKE :search OR c.customer_code ILIKE :search OR c.company ILIKE :search)',
          { search: `%${query.search}%` },
        )
        .orderBy('c.updated_at', 'DESC')
        .skip(skip)
        .take(limit)
        .getMany();
      const searchTotal = await this.customerRepo
        .createQueryBuilder('c')
        .where('c.organization_id = :orgId', { orgId })
        .andWhere(
          '(c.first_name ILIKE :search OR c.last_name ILIKE :search OR c.email ILIKE :search OR c.customer_code ILIKE :search OR c.company ILIKE :search)',
          { search: `%${query.search}%` },
        )
        .getCount();
      return { customers: searchResults, total: searchTotal };
    }

    return { customers, total };
  }

  async updateCustomerProfile(
    orgId: string,
    id: string,
    dto: UpdateCustomerProfileDto,
    actorId?: string,
  ): Promise<CustomerProfile> {
    const profile = await this.getCustomerProfile(orgId, id);

    const allowed: Array<keyof UpdateCustomerProfileDto> = [
      'external_id', 'first_name', 'last_name', 'email', 'phone', 'company',
      'tier', 'lifecycle_stage', 'notes', 'metadata', 'tags', 'address', 'preferences',
    ];
    for (const key of allowed) {
      if (dto[key] !== undefined) (profile as any)[key] = dto[key];
    }

    // Recompute segment based on tier if tier changed
    if (dto.tier !== undefined) {
      profile.segment =
        dto.tier === CustomerTier.PLATINUM
          ? CustomerSegment.CHAMPIONS
          : dto.tier === CustomerTier.GOLD
            ? CustomerSegment.LOYAL
            : dto.tier === CustomerTier.SILVER
              ? CustomerSegment.POTENTIAL
              : CustomerSegment.NEW;
    }

    const saved: CustomerProfile = await this.customerRepo.save(profile) as CustomerProfile;

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'cdp.customer.update',
      resource_type: 'customer_profile',
      resource_id: id,
      metadata: dto as Record<string, unknown>,
    });

    return saved as CustomerProfile;
  }

  async deleteCustomerProfile(
    orgId: string,
    id: string,
    actorId?: string,
  ): Promise<void> {
    const profile = await this.getCustomerProfile(orgId, id);
    await this.customerRepo.remove(profile);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'cdp.customer.delete',
      resource_type: 'customer_profile',
      resource_id: id,
    });
  }

  // ============================================================
  // Event Tracking
  // ============================================================

  async trackEvent(
    orgId: string,
    dto: TrackEventDto,
    actorId?: string,
  ): Promise<CustomerEvent> {
    const profile = await this.customerRepo.findOne({
      where: { id: dto.customer_profile_id, organization_id: orgId },
    });
    if (!profile) throw new NotFoundException('Customer profile not found');

    const event = this.eventRepo.create({
      organization_id: orgId,
      customer_profile_id: dto.customer_profile_id,
      event_type: dto.event_type,
      event_name: dto.event_name,
      event_data: dto.event_data || {},
      source: dto.source || null,
      source_id: dto.source_id || null,
      value: dto.value || null,
      currency: dto.currency || 'INR',
      ip_address: dto.ip_address || null,
      user_agent: dto.user_agent || null,
      session_id: dto.session_id || null,
    } as any);

    const saved: CustomerEvent = await this.eventRepo.save(event) as unknown as CustomerEvent;

    // Update customer aggregates based on event
    if (dto.event_type === CustomerEventType.PURCHASE && dto.value) {
      await this.updateCustomerAggregates(orgId, dto.customer_profile_id, dto.value);
    }

    return saved as CustomerEvent;
  }

  async getCustomerEvents(
    orgId: string,
    customer_profile_id: string,
    limit = 50,
  ): Promise<CustomerEvent[]> {
    return this.eventRepo.find({
      where: {
        organization_id: orgId,
        customer_profile_id: customer_profile_id,
      },
      order: { created_at: 'DESC' },
      take: limit,
    });
  }

  // ============================================================
  // Segments
  // ============================================================

  async createSegment(
    orgId: string,
    dto: CreateSegmentDto,
    actorId?: string,
  ): Promise<CustomerSegmentEntity> {
    const existing = await this.segmentRepo.findOne({
      where: { organization_id: orgId, name: dto.name },
    });
    if (existing) {
      throw new BadRequestException(
        `Segment "${dto.name}" already exists`,
      );
    }

    const segment = this.segmentRepo.create({
      ...dto,
      organization_id: orgId,
      is_active: true,
      member_count: 0,
    });
    const saved = await this.segmentRepo.save(segment);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'cdp.segment.create',
      resource_type: 'customer_segment',
      resource_id: saved.id,
      metadata: { name: dto.name, segment_type: dto.segment_type },
    });

    return saved as CustomerSegmentEntity;
  }

  async listSegments(orgId: string): Promise<CustomerSegmentEntity[]> {
    return this.segmentRepo.find({
      where: { organization_id: orgId, is_active: true },
      order: { name: 'ASC' },
    });
  }

  async recalculateSegment(
    orgId: string,
    segment_id: string,
    actorId?: string,
  ): Promise<{ segment_id: string; member_count: number }> {
    const segment = await this.segmentRepo.findOne({
      where: { id: segment_id, organization_id: orgId },
    });
    if (!segment) throw new NotFoundException('Segment not found');

    // Remove existing memberships
    await this.membershipRepo.delete({
      organization_id: orgId,
      segment_id: segment_id,
    });

    // Calculate new memberships based on criteria
    const members = await this.evaluateSegmentCriteria(orgId, segment.criteria);

    const memberships = members.map((customerId) =>
      this.membershipRepo.create({
        organization_id: orgId,
        segment_id: segment_id,
        customer_profile_id: customerId,
        added_at: new Date(),
      }),
    );

    if (memberships.length > 0) {
      await this.membershipRepo.save(memberships);
    }

    segment.member_count = memberships.length;
    segment.last_calculated_at = new Date();
    await this.segmentRepo.save(segment);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'cdp.segment.recalculate',
      resource_type: 'customer_segment',
      resource_id: segment_id,
      metadata: { member_count: memberships.length },
    });

    return { segment_id: segment_id, member_count: memberships.length };
  }

  private async evaluateSegmentCriteria(
    orgId: string,
    criteria: Record<string, any>,
  ): Promise<string[]> {
    const qb = this.customerRepo.createQueryBuilder('c').where(
      'c.organization_id = :orgId',
      { orgId },
    );

    // Simple criteria evaluation: support field operators
    for (const [key, value] of Object.entries(criteria)) {
      if (key === 'tier') {
        qb.andWhere('c.tier = :tier', { tier: value });
      } else if (key === 'segment') {
        qb.andWhere('c.segment = :segment', { segment: value });
      } else if (key === 'min_total_spend') {
        qb.andWhere('c.total_spend >= :min_total_spend', {
          min_total_spend: value,
        });
      } else if (key === 'max_churn_risk') {
        qb.andWhere('c.churn_risk_score <= :max_churn_risk', {
          max_churn_risk: value,
        });
      } else if (key === 'min_order_count') {
        qb.andWhere('c.order_count >= :min_order_count', {
          min_order_count: value,
        });
      } else if (key === 'has_email') {
        qb.andWhere(value ? 'c.email IS NOT NULL' : 'c.email IS NULL');
      } else if (key === 'lifecycle_stage') {
        qb.andWhere('c.lifecycle_stage = :lifecycle_stage', {
          lifecycle_stage: value,
        });
      }
    }

    const customers = await qb.getMany();
    return customers.map((c) => c.id);
  }

  async getSegmentMembers(
    orgId: string,
    segment_id: string,
  ): Promise<CustomerProfile[]> {
    const memberships = await this.membershipRepo.find({
      where: { organization_id: orgId, segment_id: segment_id, removed_at: null },
    });

    if (memberships.length === 0) return [];

    const customerIds = memberships.map((m) => m.customer_profile_id);
    return this.customerRepo.find({
      where: { id: In(customerIds), organization_id: orgId },
    });
  }

  // ============================================================
  // Customer Aggregates & Stats
  // ============================================================

  private async updateCustomerAggregates(
    orgId: string,
    customer_profile_id: string,
    orderValue: number,
  ): Promise<void> {
    const profile = await this.customerRepo.findOne({
      where: { id: customer_profile_id, organization_id: orgId },
    });
    if (!profile) return;

    const now = new Date();
    profile.total_spend = Number(profile.total_spend) + orderValue;
    profile.order_count = (profile.order_count || 0) + 1;
    profile.total_orders = (profile.total_orders || 0) + 1;
    profile.last_order_date = now;
    if (!profile.first_order_date) profile.first_order_date = now;
    profile.avg_order_value =
      profile.order_count > 0
        ? Number(profile.total_spend) / profile.order_count
        : 0;
    profile.customer_lifetime_value =
      Number(profile.customer_lifetime_value) + orderValue;

    // Recompute churn risk (simple heuristic based on recency)
    const daysSinceLastOrder = profile.last_order_date
      ? Math.floor(
          (now.getTime() - new Date(profile.last_order_date).getTime()) /
            (1000 * 60 * 60 * 24),
        )
      : 999;
    profile.churn_risk_score = Math.min(
      100,
      Math.floor((daysSinceLastOrder / 90) * 100),
    );

    // Recompute tier based on CLV
    if (profile.customer_lifetime_value >= 100000) {
      profile.tier = CustomerTier.PLATINUM;
      profile.segment = CustomerSegment.CHAMPIONS;
    } else if (profile.customer_lifetime_value >= 50000) {
      profile.tier = CustomerTier.GOLD;
      profile.segment = CustomerSegment.LOYAL;
    } else if (profile.customer_lifetime_value >= 10000) {
      profile.tier = CustomerTier.SILVER;
      profile.segment = CustomerSegment.POTENTIAL;
    } else {
      profile.tier = CustomerTier.BRONZE;
      profile.segment = CustomerSegment.NEW;
    }

    await this.customerRepo.save(profile);
  }

  async getCustomerStats(orgId: string): Promise<CustomerStats> {
    const [customers, total] = await this.customerRepo.findAndCount({
      where: { organization_id: orgId },
    });

    const bySegment: Record<string, number> = {};
    const byTier: Record<string, number> = {};
    let totalSpend = 0;
    let totalClv = 0;
    let totalChurnRisk = 0;
    let newThisMonth = 0;
    let atRiskCount = 0;

    const now = new Date();
    const monthStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      1,
    );

    for (const c of customers) {
      bySegment[c.segment] = (bySegment[c.segment] || 0) + 1;
      byTier[c.tier] = (byTier[c.tier] || 0) + 1;
      totalSpend += Number(c.total_spend || 0);
      totalClv += Number(c.customer_lifetime_value || 0);
      totalChurnRisk += c.churn_risk_score || 0;
      if (c.created_at >= monthStart) newThisMonth++;
      if (c.churn_risk_score >= 70) atRiskCount++;
    }

    return {
      total_customers: total,
      by_segment: bySegment,
      by_tier: byTier,
      total_spend: Math.round(totalSpend * 100) / 100,
      avg_clv: total > 0 ? Math.round((totalClv / total) * 100) / 100 : 0,
      avg_churn_risk: total > 0 ? Math.round((totalChurnRisk / total) * 100) / 100 : 0,
      new_this_month: newThisMonth,
      at_risk_count: atRiskCount,
    };
  }
}
