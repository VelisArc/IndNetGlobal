import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Between, IsNull } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { v4 as uuidv4 } from 'uuid';

import {
  ChannelPartner,
  PartnerTier,
  PartnerClassification,
  PartnerStatus,
  PartnerProgram,
  DealRegistration,
  DealStatus,
  PartnerCommission,
  CommissionStatus,
  CommissionType,
} from './entities';
import {
  CreateChannelPartnerDto,
  UpdateChannelPartnerDto,
  ListChannelPartnersQuery,
  CreatePartnerProgramDto,
  CreateDealRegistrationDto,
  UpdateDealRegistrationDto,
  CreatePartnerCommissionDto,
  ApproveCommissionDto,
  PayCommissionDto,
  PartnerStats,
  DealStats,
} from './dto';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';

@Injectable()
export class ChannelPartnerService {
  private readonly logger = new Logger(ChannelPartnerService.name);

  constructor(
    @InjectRepository(ChannelPartner)
    private readonly partnerRepo: Repository<ChannelPartner>,
    @InjectRepository(PartnerProgram)
    private readonly programRepo: Repository<PartnerProgram>,
    @InjectRepository(DealRegistration)
    private readonly dealRepo: Repository<DealRegistration>,
    @InjectRepository(PartnerCommission)
    private readonly commissionRepo: Repository<PartnerCommission>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== PARTNERS ====================

  async createPartner(
    organizationId: string,
    userId: string,
    data: CreateChannelPartnerDto,
  ): Promise<ChannelPartner> {
    const existing = await this.partnerRepo.findOne({
      where: { partnerCode: data.partnerCode, organizationId },
    });
    if (existing) {
      throw new ConflictException('A partner with this code already exists');
    }

    if (data.contactEmail) {
      const emailTaken = await this.partnerRepo.findOne({
        where: { contactEmail: data.contactEmail, organizationId },
      });
      if (emailTaken) {
        throw new ConflictException('Contact email already in use by another partner');
      }
    }

    const partner = this.partnerRepo.create({
      ...data,
      organizationId,
      createdById: userId,
      tier: data.tier ?? 'bronze',
      status: data.status ?? 'prospect',
    });

    const saved = await this.partnerRepo.save(partner);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'channel_partner.create',
      entityType: 'channel_partners',
      entityId: saved.id,
      metadata: { partnerCode: saved.partnerCode, name: saved.name, classification: saved.classification },
    });

    this.eventEmitter.emit('channel.partner.created', {
      organizationId,
      partnerId: saved.id,
      partnerCode: saved.partnerCode,
      classification: saved.classification,
    });

    return saved;
  }

  async listPartners(
    organizationId: string,
    query: ListChannelPartnersQuery,
  ): Promise<ChannelPartner[]> {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 50, 100);
    const skip = (page - 1) * limit;

    // Fetch all then filter client-side for search across sqlite/postgres parity
    const all = await this.partnerRepo.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });

    let filtered = all;
    if (query.search) {
      const s = query.search.toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.name.toLowerCase().includes(s) ||
          p.partnerCode.toLowerCase().includes(s) ||
          (p.contactName?.toLowerCase().includes(s) ?? false) ||
          (p.contactEmail?.toLowerCase().includes(s) ?? false),
      );
    }
    if (query.tier) filtered = filtered.filter((p) => p.tier === query.tier);
    if (query.status) filtered = filtered.filter((p) => p.status === query.status);
    if (query.classification)
      filtered = filtered.filter((p) => p.classification === query.classification);

    const start = skip;
    const end = start + limit;
    return filtered.slice(start, end);
  }

  async getPartner(id: string, organizationId: string): Promise<ChannelPartner> {
    const partner = await this.partnerRepo.findOne({ where: { id, organizationId } });
    if (!partner) throw new NotFoundException('Channel partner not found');
    return partner;
  }

  async updatePartner(
    id: string,
    organizationId: string,
    userId: string,
    data: UpdateChannelPartnerDto,
  ): Promise<ChannelPartner> {
    const partner = await this.getPartner(id, organizationId);

    if (data.contactEmail && data.contactEmail !== partner.contactEmail) {
      const emailTaken = await this.partnerRepo.findOne({
        where: { contactEmail: data.contactEmail, organizationId },
      });
      if (emailTaken && emailTaken.id !== id) {
        throw new ConflictException('Contact email already in use by another partner');
      }
    }

    Object.assign(partner, data);
    const saved = await this.partnerRepo.save(partner);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'channel_partner.update',
      entityType: 'channel_partners',
      entityId: saved.id,
      metadata: { partnerCode: saved.partnerCode, name: saved.name },
    });

    this.eventEmitter.emit('channel.partner.updated', {
      organizationId,
      partnerId: saved.id,
    });

    return saved;
  }

  async deletePartner(id: string, organizationId: string): Promise<void> {
    const partner = await this.getPartner(id, organizationId);

    const activeDeals = await this.dealRepo.count({
      where: { partnerId: id, organizationId },
    });
    if (activeDeals > 0) {
      throw new BadRequestException(
        'Cannot delete a partner that has deal registrations',
      );
    }

    await this.partnerRepo.remove(partner);

    await this.auditService.log({
      organizationId,
      userId: undefined,
      action: 'channel_partner.delete',
      entityType: 'channel_partners',
      entityId: partner.id,
      metadata: { partnerCode: partner.partnerCode },
    });

    this.eventEmitter.emit('channel.partner.deleted', {
      organizationId,
      partnerId: partner.id,
    });
  }

  async getPartnerStats(organizationId: string): Promise<PartnerStats> {
    const all = await this.partnerRepo.find({ where: { organizationId } });

    const byTier: Record<string, number> = {};
    const byStatus: Record<string, number> = {};
    let totalLifetimeRevenue = 0;
    let totalLifetimeCommission = 0;
    let activePartners = 0;

    for (const p of all) {
      byTier[p.tier] = (byTier[p.tier] ?? 0) + 1;
      byStatus[p.status] = (byStatus[p.status] ?? 0) + 1;
      totalLifetimeRevenue += Number(p.lifetimeRevenue);
      totalLifetimeCommission += Number(p.lifetimeCommission);
      if (p.status === 'active') activePartners++;
    }

    const openDeals = await this.dealRepo.count({
      where: {
        organizationId,
        status: In(['registered', 'validated', 'accepted']),
      },
    });

    const pendingCommissionsResult = await this.commissionRepo.find({
      where: {
        organizationId,
        status: In(['accrued', 'approved']),
      },
      select: ['commissionAmount'],
    });
    const pendingCommissions = pendingCommissionsResult.reduce(
      (acc, c) => acc + Number(c.commissionAmount),
      0,
    );

    return {
      totalPartners: all.length,
      activePartners,
      byTier,
      byStatus,
      totalLifetimeRevenue,
      totalLifetimeCommission,
      openDeals,
      pendingCommissions: pendingCommissions ?? 0,
    };
  }

  // ==================== PARTNER PROGRAMS ====================

  async createProgram(
    organizationId: string,
    userId: string,
    data: CreatePartnerProgramDto,
  ): Promise<PartnerProgram> {
    const program = this.programRepo.create({
      ...data,
      organizationId,
      effectiveFrom: data.effectiveFrom ? new Date(data.effectiveFrom) : new Date(),
      effectiveTo: data.effectiveTo ? new Date(data.effectiveTo) : undefined,
    });

    const saved = await this.programRepo.save(program);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'partner_program.create',
      entityType: 'partner_programs',
      entityId: saved.id,
      metadata: { name: saved.name, tier: saved.tier, commissionRate: saved.commissionRate },
    });

    return saved;
  }

  async listPrograms(organizationId: string): Promise<PartnerProgram[]> {
    return this.programRepo.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  // ==================== DEAL REGISTRATIONS ====================

  async registerDeal(
    organizationId: string,
    userId: string,
    data: CreateDealRegistrationDto,
  ): Promise<DealRegistration> {
    const partner = await this.partnerRepo.findOne({
      where: { id: data.partnerId, organizationId },
    });
    if (!partner) throw new NotFoundException('Channel partner not found');

    if (data.partnerProgramId) {
      const program = await this.programRepo.findOne({
        where: { id: data.partnerProgramId, organizationId },
      });
      if (!program) throw new NotFoundException('Partner program not found');
    }

    const dealNumber = `DR-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

    const deal = this.dealRepo.create({
      ...data,
      organizationId,
      dealNumber,
      status: 'registered',
      registrationDate: new Date(),
      createdById: userId,
    });

    const saved = await this.dealRepo.save(deal);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'deal_registration.create',
      entityType: 'deal_registrations',
      entityId: saved.id,
      metadata: { dealNumber: saved.dealNumber, customerName: saved.customerName, estimatedValue: saved.estimatedValue },
    });

    this.eventEmitter.emit('deal.registered', {
      organizationId,
      dealId: saved.id,
      dealNumber: saved.dealNumber,
      partnerId: saved.partnerId,
    });

    return saved;
  }

  async listDeals(organizationId: string): Promise<DealRegistration[]> {
    return this.dealRepo.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async getDeal(id: string, organizationId: string): Promise<DealRegistration> {
    const deal = await this.dealRepo.findOne({ where: { id, organizationId } });
    if (!deal) throw new NotFoundException('Deal registration not found');
    return deal;
  }

  async updateDeal(
    id: string,
    organizationId: string,
    userId: string,
    data: UpdateDealRegistrationDto,
  ): Promise<DealRegistration> {
    const deal = await this.getDeal(id, organizationId);

    const previousStatus = deal.status;
    Object.assign(deal, data);

    if (data.status && data.status !== previousStatus) {
      deal.closedAt =
        data.status === 'closed_won' || data.status === 'closed_lost'
          ? new Date()
          : deal.closedAt;
    }

    const saved = await this.dealRepo.save(deal);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'deal_registration.update',
      entityType: 'deal_registrations',
      entityId: saved.id,
      metadata: { dealNumber: saved.dealNumber, status: saved.status },
    });

    this.eventEmitter.emit('deal.updated', {
      organizationId,
      dealId: saved.id,
      previousStatus,
      newStatus: saved.status,
    });

    return saved;
  }

  async getDealStats(organizationId: string): Promise<DealStats> {
    const all = await this.dealRepo.find({ where: { organizationId } });

    const byStatus: Record<string, number> = {};
    let totalEstimatedValue = 0;
    let totalActualValue = 0;
    let totalCommission = 0;
    let closedWon = 0;

    for (const d of all) {
      byStatus[d.status] = (byStatus[d.status] ?? 0) + 1;
      totalEstimatedValue += Number(d.estimatedValue);
      totalActualValue += Number(d.actualValue);
      totalCommission += Number(d.commissionAmount);
      if (d.status === 'closed_won') closedWon++;
    }

    const conversionRate = all.length
      ? Math.round((closedWon / all.length) * 10000) / 100
      : 0;

    return {
      totalDeals: all.length,
      byStatus,
      totalEstimatedValue,
      totalActualValue,
      totalCommission,
      conversionRate,
    };
  }

  // ==================== PARTNER COMMISSIONS ====================

  async createCommission(
    organizationId: string,
    userId: string,
    data: CreatePartnerCommissionDto,
  ): Promise<PartnerCommission> {
    const partner = await this.partnerRepo.findOne({
      where: { id: data.partnerId, organizationId },
    });
    if (!partner) throw new NotFoundException('Channel partner not found');

    if (data.dealRegistrationId) {
      const deal = await this.dealRepo.findOne({
        where: { id: data.dealRegistrationId, organizationId },
      });
      if (!deal) throw new NotFoundException('Deal registration not found');
    }

    const commissionAmount = Number(
      (Number(data.baseAmount) * Number(data.commissionRate)) / 100,
    );

    const commissionNumber = `PC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

    const commission = this.commissionRepo.create({
      ...data,
      organizationId,
      commissionNumber,
      commissionAmount,
      status: 'accrued',
      earnedDate: data.earnedDate ? new Date(data.earnedDate) : new Date(),
      createdById: userId,
    });

    const saved = await this.commissionRepo.save(commission);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'partner_commission.create',
      entityType: 'partner_commissions',
      entityId: saved.id,
      metadata: { commissionNumber: saved.commissionNumber, partnerId: saved.partnerId, commissionAmount: saved.commissionAmount },
    });

    this.eventEmitter.emit('commission.accrued', {
      organizationId,
      commissionId: saved.id,
      partnerId: saved.partnerId,
      amount: saved.commissionAmount,
    });

    return saved;
  }

  async listCommissions(organizationId: string): Promise<PartnerCommission[]> {
    return this.commissionRepo.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async approveCommission(
    id: string,
    organizationId: string,
    userId: string,
    data: ApproveCommissionDto,
  ): Promise<PartnerCommission> {
    const commission = await this.commissionRepo.findOne({
      where: { id, organizationId },
    });
    if (!commission) throw new NotFoundException('Commission not found');
    if (commission.status !== 'accrued') {
      throw new BadRequestException('Only accrued commissions can be approved');
    }

    commission.status = 'approved';
    const saved = await this.commissionRepo.save(commission);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'partner_commission.approve',
      entityType: 'partner_commissions',
      entityId: saved.id,
      metadata: { commissionNumber: saved.commissionNumber, notes: data.notes },
    });

    this.eventEmitter.emit('commission.approved', {
      organizationId,
      commissionId: saved.id,
      partnerId: saved.partnerId,
    });

    return saved;
  }

  async payCommission(
    id: string,
    organizationId: string,
    userId: string,
    data: PayCommissionDto,
  ): Promise<PartnerCommission> {
    const commission = await this.commissionRepo.findOne({
      where: { id, organizationId },
    });
    if (!commission) throw new NotFoundException('Commission not found');
    if (commission.status !== 'approved') {
      throw new BadRequestException('Only approved commissions can be paid');
    }

    commission.status = 'paid';
    commission.paidDate = new Date();
    commission.paymentReference = data.paymentReference;
    const saved = await this.commissionRepo.save(commission);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'partner_commission.pay',
      entityType: 'partner_commissions',
      entityId: saved.id,
      metadata: { commissionNumber: saved.commissionNumber, paymentReference: saved.paymentReference },
    });

    this.eventEmitter.emit('commission.paid', {
      organizationId,
      commissionId: saved.id,
      partnerId: saved.partnerId,
      amount: saved.commissionAmount,
    });

    return saved;
  }
}
