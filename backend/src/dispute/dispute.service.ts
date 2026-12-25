import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { MarketplaceOrder } from '../marketplace/entities/marketplace-order.entity';
import { User } from '../iam/entities/user.entity';
import { PLATFORM_OPERATIONS_ROLES } from '../admin/platform-team.constants';
import { Dispute, DisputeMessage, SettlementStatus, SettlementEvent } from './entities/dispute.entity';
import { coordinatedTransaction } from '../utils/database-transaction';
import {
  AdminDisputeUpdateDto,
  CreateDisputeDto,
  ProposeResolutionDto,
  SettlementSubmissionDto, SettlementReviewDto, PlatformSettlementReviewDto,
} from './dto';

const ACTIVE_STATUSES = ['open', 'seller_responded', 'under_review'];
const CLOSED_STATUSES = ['resolved', 'rejected', 'closed'];
const DISPUTABLE_ORDER_STATUSES = [
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
];
const WORKSPACE_ROLES = [
  'owner',
  'super_admin',
  'workspace_owner',
  'org_admin',
  'procurement_manager',
];

@Injectable()
export class DisputeService {
  private readonly logger = new Logger(DisputeService.name);

  constructor(
    @InjectRepository(Dispute)
    private readonly disputeRepo: Repository<Dispute>,
    @InjectRepository(MarketplaceOrder)
    private readonly orderRepo: Repository<MarketplaceOrder>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  async create(user: any, dto: CreateDisputeDto): Promise<any> {
    const orgId = user?.organization_id;
    if (!orgId) throw new ForbiddenException('Workspace required');

    let saved: Dispute;
    try {
      saved = await coordinatedTransaction(this.disputeRepo.manager, async manager => {
        const orders = manager.getRepository(this.orderRepo.target);
        const orderQuery = orders.createQueryBuilder('o').where('o.id = :id', { id: dto.order_id });
        if (manager.connection.options.type === 'postgres') orderQuery.setLock('pessimistic_write');
        const order = await orderQuery.getOne();
        if (!order) throw new NotFoundException('Order not found');

        const isBuyer = order.buyer_org_id === orgId;
        const isSeller = order.seller_org_id === orgId;
        if (!isBuyer && !isSeller) {
          throw new ForbiddenException('You are not a party to this order');
        }
        if (!DISPUTABLE_ORDER_STATUSES.includes(order.status)) {
          throw new BadRequestException(
            'A dispute can be raised after the order is confirmed',
          );
        }

        const disputes = manager.getRepository(Dispute);
        const existing = await disputes.findOne({
          where: [
            { order_id: order.id, status: In(ACTIVE_STATUSES as any) },
            { order_id: order.id, settlement_status: In(['pending', 'submitted', 'challenged'] as SettlementStatus[]) },
          ],
        });
        if (existing) {
          throw new ConflictException(
            `An active dispute already exists for this order (${existing.dispute_number})`,
          );
        }

        const role: 'buyer' | 'seller' = isBuyer ? 'buyer' : 'seller';
        const dispute = disputes.create({
          dispute_number: this.nextNumber(),
          order_id: order.id,
          order_number: order.order_number,
          product_name: order.product_name,
          order_total: order.total_amount,
          order_currency: order.currency,
          buyer_org_id: order.buyer_org_id,
          buyer_name: order.buyer_name,
          seller_org_id: order.seller_org_id,
          seller_name: order.seller_name,
          raised_by_user_id: user.id,
          raised_by_role: role,
          reason: dto.reason,
          description: dto.description.trim(),
          status: 'open',
          messages: [this.message(user, role, dto.description.trim())],
        });

        const created = await disputes.save(dispute);
        await this.auditService.log({
          organization_id: created.buyer_org_id, actor_user_id: user.id,
          action: 'dispute.create', resource_type: 'dispute', resource_id: created.id,
          metadata: { dispute_number: created.dispute_number, order_id: created.order_id },
        }, manager);
        return created;
      });
    } catch (error) {
      if (['23505', 'SQLITE_CONSTRAINT_UNIQUE'].includes((error as { code?: string })?.code || '')) {
        throw new ConflictException(
          'An active dispute already exists for this order',
        );
      }
      throw error;
    }

    const counterparty =
      saved.raised_by_role === 'buyer' ? saved.seller_org_id : saved.buyer_org_id;
    await this.notifyOrg(
      counterparty,
      'New order dispute',
      `${saved.dispute_number}: ${saved.product_name} — ${this.reasonLabel(saved.reason)}`,
      saved.id,
    );
    return this.toWorkspaceDto(saved, orgId);
  }

  async list(user: any, query: any): Promise<any> {
    const orgId = user?.organization_id;
    if (!orgId) throw new ForbiddenException('Workspace required');
    const page = Math.max(1, Math.floor(Number(query?.page) || 1));
    const limit = Math.min(
      50,
      Math.max(1, Math.floor(Number(query?.limit) || 20)),
    );
    const qb = this.disputeRepo
      .createQueryBuilder('dispute')
      .where(
        '(dispute.buyer_org_id = :orgId OR dispute.seller_org_id = :orgId)',
        {
          orgId,
        },
      );
    if (
      query?.status &&
      [...ACTIVE_STATUSES, ...CLOSED_STATUSES].includes(String(query.status))
    ) {
      qb.andWhere('dispute.status = :status', { status: query.status });
    }
    const [rows, total] = await qb
      .orderBy('dispute.updated_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return {
      items: rows.map((row) => this.summary(row, orgId)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getOne(user: any, id: string): Promise<any> {
    const orgId = user?.organization_id;
    const dispute = await this.disputeRepo.findOne({ where: { id } });
    if (!dispute) throw new NotFoundException('Dispute not found');
    if (dispute.buyer_org_id !== orgId && dispute.seller_org_id !== orgId) {
      throw new ForbiddenException('You are not a party to this dispute');
    }
    return this.toWorkspaceDto(dispute, orgId);
  }

  async addMessage(user: any, id: string, message: string): Promise<any> {
    const saved = await this.mutate(id, user, dispute => {
      this.assertOpen(dispute);
      const role = this.roleFor(dispute, user.organization_id);
      dispute.messages = [...this.messages(dispute), this.message(user, role, message.trim())];
    });
    const role = this.roleFor(saved, user.organization_id);
    await this.audit('dispute.message', saved, user);
    const counterparty =
      role === 'buyer' ? saved.seller_org_id : saved.buyer_org_id;
    await this.notifyOrg(
      counterparty,
      'New dispute message',
      `${saved.dispute_number}: ${message.trim().slice(0, 140)}`,
      saved.id,
    );
    return this.toWorkspaceDto(saved, user.organization_id);
  }

  async proposeResolution(
    user: any,
    id: string,
    dto: ProposeResolutionDto,
  ): Promise<any> {
    const saved = await this.mutate(id, user, dispute => {
      if (this.roleFor(dispute, user.organization_id) !== 'seller')
        throw new ForbiddenException('Only the seller can propose a resolution');
      if (!['open', 'seller_responded'].includes(dispute.status))
        throw new ConflictException('This case cannot receive a seller proposal');
      if ((dispute.proposal_id || null) !== (dto.expected_proposal_id || null))
        throw new ConflictException('The proposal changed. Refresh the case before submitting a revision.');
      dispute.proposed_resolution = dto.resolution as any;
      dispute.resolution_notes = dto.notes?.trim() || null;
      dispute.proposal_id = randomUUID();
      dispute.proposal_revision = (dispute.proposal_revision || 0) + 1;
      dispute.proposal_history = [...(dispute.proposal_history || []), {
        id: dispute.proposal_id, revision: dispute.proposal_revision, resolution: dispute.proposed_resolution,
        notes: dispute.resolution_notes, proposed_by: user.id, created_at: new Date().toISOString(),
      }];
      dispute.status = 'seller_responded';
      dispute.messages = [...this.messages(dispute), this.systemMessage(
        'Seller proposed resolution revision ' + dispute.proposal_revision + ': ' + this.resolutionLabel(dto.resolution) +
          (dto.notes ? ' — ' + dto.notes.trim() : ''), dispute.seller_org_id, 'seller')];
    });
    await this.audit('dispute.propose_resolution', saved, user);
    await this.notifyOrg(
      saved.buyer_org_id,
      'Seller proposed a dispute resolution',
      `${saved.dispute_number}: ${this.resolutionLabel(dto.resolution)}`,
      saved.id,
    );
    return this.toWorkspaceDto(saved, user.organization_id);
  }

  async acceptResolution(user: any, id: string, proposalId?: string): Promise<any> {
    const saved = await this.mutate(id, user, dispute => {
      if (this.roleFor(dispute, user.organization_id) !== 'buyer')
        throw new ForbiddenException('Only the buyer can accept a resolution');
      if (dispute.status !== 'seller_responded' || !dispute.proposed_resolution || !proposalId || dispute.proposal_id !== proposalId)
        throw new ConflictException('The proposal changed or is no longer available. Refresh the case before accepting.');
      dispute.status = 'resolved';
      dispute.resolution = dispute.proposed_resolution;
      dispute.accepted_proposal_id = proposalId;
      dispute.settlement_status = dispute.resolution === 'rejected' ? 'not_required' : 'pending';
      dispute.resolved_at = new Date();
      dispute.resolved_by = user.id;
      dispute.messages = [...this.messages(dispute), this.systemMessage(
        'Buyer accepted resolution revision ' + dispute.proposal_revision + '.', user.organization_id, 'buyer')];
    });
    await this.audit('dispute.accept_resolution', saved, user);
    await this.notifyOrg(
      saved.seller_org_id,
      'Dispute resolution accepted',
      `${saved.dispute_number} was accepted by the buyer`,
      saved.id,
    );
    return this.toWorkspaceDto(saved, user.organization_id);
  }

  async escalate(user: any, id: string): Promise<any> {
    const saved = await this.mutate(id, user, dispute => {
      this.assertOpen(dispute);
      if (dispute.status === 'under_review') throw new ConflictException('Case is already under review');
      dispute.status = 'under_review';
      dispute.messages = [...this.messages(dispute), this.systemMessage('Escalated to the platform mediation team.', user.organization_id)];
    });
    await this.audit('dispute.escalate', saved, user);
    await this.notifyPlatformTeam(saved);
    const counterparty =
      saved.buyer_org_id === user.organization_id ? saved.seller_org_id : saved.buyer_org_id;
    await this.notifyOrg(
      counterparty,
      'Dispute escalated',
      `${saved.dispute_number} is now under platform review`,
      saved.id,
    );
    return this.toWorkspaceDto(saved, user.organization_id);
  }

  async adminList(query: any): Promise<any> {
    const page = Math.max(1, Math.floor(Number(query?.page) || 1));
    const limit = Math.min(
      100,
      Math.max(1, Math.floor(Number(query?.limit) || 25)),
    );
    const qb = this.disputeRepo.createQueryBuilder('dispute');
    if (query?.status) {
      qb.andWhere('dispute.status = :status', { status: query.status });
    }
    if (['not_required', 'pending', 'submitted', 'confirmed', 'challenged'].includes(query?.settlement_status))
      qb.andWhere('dispute.settlement_status = :settlement', { settlement: query.settlement_status });
    const search = String(query?.q || '').trim();
    if (search) {
      qb.andWhere(
        '(dispute.dispute_number ILIKE :search OR dispute.order_number ILIKE :search OR dispute.product_name ILIKE :search)',
        { search: `%${search}%` },
      );
    }
    const [rows, total] = await qb
      .orderBy('dispute.updated_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return {
      items: rows.map((row) => this.toAdminDto(row)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      counts: await this.statusCounts(),
    };
  }

  async adminGet(id: string): Promise<any> {
    const dispute = await this.disputeRepo.findOne({ where: { id } });
    if (!dispute) throw new NotFoundException('Dispute not found');
    return this.toAdminDto(dispute);
  }

  async adminUpdate(
    user: any,
    id: string,
    dto: AdminDisputeUpdateDto,
  ): Promise<any> {
    const saved = await this.mutate(id, null, dispute => {
    if (CLOSED_STATUSES.includes(dispute.status) && !(dto.status === 'closed' && ['resolved', 'rejected'].includes(dispute.status)))
      throw new ConflictException('A final dispute cannot be reopened or changed');
    const alreadyFinal = CLOSED_STATUSES.includes(dispute.status);
    if (alreadyFinal && dto.resolution && dto.resolution !== dispute.resolution)
      throw new ConflictException('A final resolution cannot be changed');
    dispute.status = dto.status as any;
    if (!alreadyFinal && dto.resolution) dispute.resolution = dto.resolution as any;
    if (!alreadyFinal && dto.notes !== undefined) {
      dispute.resolution_notes = dto.notes?.trim() || null;
    }
    if (!alreadyFinal && ['resolved', 'rejected', 'closed'].includes(dto.status)) {
      if (dto.status === 'resolved' && !dispute.resolution) {
        dispute.resolution = 'other';
      }
      dispute.resolved_at = new Date();
      dispute.resolved_by = user.id;
      dispute.settlement_status = ['resolved', 'closed'].includes(dto.status) && dispute.resolution && dispute.resolution !== 'rejected'
        ? 'pending' : 'not_required';
    }
    dispute.messages = [
      ...this.messages(dispute),
      this.systemMessage(
        `Platform review marked this dispute ${dto.status.replace(/_/g, ' ')}` +
          (dto.resolution ? ` (${this.resolutionLabel(dto.resolution)})` : '') +
          (dto.notes ? ` — ${dto.notes.trim()}` : ''),
        user.organization_id,
        'platform',
      ),
    ];
    });
    await this.audit('dispute.admin_update', saved, user, {
      status: dto.status,
      resolution: dto.resolution || null,
    });
    await Promise.all([
      this.notifyOrg(
        saved.buyer_org_id,
        'Dispute status updated',
        `${saved.dispute_number} is now ${dto.status.replace(/_/g, ' ')}`,
        saved.id,
      ),
      this.notifyOrg(
        saved.seller_org_id,
        'Dispute status updated',
        `${saved.dispute_number} is now ${dto.status.replace(/_/g, ' ')}`,
        saved.id,
      ),
    ]);
    return this.toAdminDto(saved);
  }

  private settlementChange(dispute: Dispute, user: any, revision: number, action: SettlementEvent['action'],
    status: SettlementStatus, notes: string, reference: string | null = null) {
    if (!['resolved', 'closed'].includes(dispute.status) || dispute.settlement_revision !== revision)
      throw new ConflictException('Settlement changed. Refresh the case before continuing.');
    const clean = typeof notes === 'string' ? notes.trim() : '';
    if (clean.length < 5 || clean.length > 2000 || (reference !== null && (reference.trim().length < 3 || reference.length > 200)))
      throw new BadRequestException('Valid settlement evidence and notes are required');
    dispute.settlement_status = status;
    dispute.settlement_revision = revision + 1;
    dispute.settlement_history = [...(dispute.settlement_history || []), {
      revision: revision + 1, action, actor_id: user.id, organization_id: user.organization_id,
      reference: reference?.trim() || null, notes: clean, created_at: new Date().toISOString(),
    }];
  }

  async submitSettlement(user: any, id: string, dto: SettlementSubmissionDto) {
    if (!dto || typeof dto.reference !== 'string') throw new BadRequestException('Settlement reference is required');
    const saved = await this.mutate(id, user, dispute => {
      if (this.roleFor(dispute, user.organization_id) !== 'seller') throw new ForbiddenException('Only the seller can submit fulfillment');
      if (dispute.settlement_status !== 'pending') throw new ConflictException('Settlement is not awaiting fulfillment');
      this.settlementChange(dispute, user, dto.revision, 'submitted', 'submitted', dto.notes, dto.reference);
    });
    await this.audit('dispute.settlement_submitted', saved, user);
    await this.notifyOrg(saved.buyer_org_id, 'Dispute fulfillment submitted', saved.dispute_number + ' needs your review', saved.id);
    return this.toWorkspaceDto(saved, user.organization_id);
  }

  async reviewSettlement(user: any, id: string, dto: SettlementReviewDto) {
    if (!dto || !['confirm', 'challenge'].includes(dto.decision)) throw new BadRequestException('Invalid settlement decision');
    const saved = await this.mutate(id, user, dispute => {
      if (this.roleFor(dispute, user.organization_id) !== 'buyer') throw new ForbiddenException('Only the buyer can review fulfillment');
      if (dispute.settlement_status !== 'submitted') throw new ConflictException('Settlement is not awaiting buyer review');
      this.settlementChange(dispute, user, dto.revision, dto.decision === 'confirm' ? 'confirmed' : 'challenged',
        dto.decision === 'confirm' ? 'confirmed' : 'challenged', dto.notes);
    });
    await this.audit('dispute.settlement_reviewed', saved, user, { decision: dto.decision });
    if (saved.settlement_status === 'challenged') await this.notifyPlatformTeam(saved);
    await this.notifyOrg(saved.seller_org_id, 'Dispute fulfillment reviewed', saved.dispute_number + ': ' + saved.settlement_status, saved.id);
    return this.toWorkspaceDto(saved, user.organization_id);
  }

  async platformReviewSettlement(user: any, id: string, dto: PlatformSettlementReviewDto) {
    if (!dto || !['confirm', 'request_changes'].includes(dto.decision)) throw new BadRequestException('Invalid platform decision');
    const saved = await this.mutate(id, null, dispute => {
      if (dispute.settlement_status !== 'challenged') throw new ConflictException('Settlement is not under platform review');
      this.settlementChange(dispute, user, dto.revision, dto.decision === 'confirm' ? 'confirmed' : 'changes_requested',
        dto.decision === 'confirm' ? 'confirmed' : 'pending', dto.notes);
    });
    await this.audit('dispute.settlement_platform_review', saved, user, { decision: dto.decision });
    await Promise.all([saved.buyer_org_id, saved.seller_org_id].map(org => this.notifyOrg(org,
      'Dispute fulfillment decision', saved.dispute_number + ': ' + saved.settlement_status, saved.id)));
    return this.toAdminDto(saved);
  }

  /** Lock the case before reading its messages, proposal and state. */
  private mutate(id: string, user: any | null, change: (dispute: Dispute) => void): Promise<Dispute> {
    return coordinatedTransaction(this.disputeRepo.manager, async manager => {
      const repo = manager.getRepository(Dispute);
      const locked = await repo.createQueryBuilder().update().set({ status: () => '"status"' })
        .where('id = :id', { id }).execute();
      if (!locked.affected) throw new NotFoundException('Dispute not found');
      const dispute = await repo.findOneBy({ id });
      if (!dispute) throw new NotFoundException('Dispute not found');
      if (user && (!user.organization_id || ![dispute.buyer_org_id, dispute.seller_org_id].includes(user.organization_id)))
        throw new ForbiddenException('You are not a party to this dispute');
      change(dispute);
      return repo.save(dispute);
    });
  }

  private assertOpen(dispute: Dispute): void {
    if (CLOSED_STATUSES.includes(dispute.status)) {
      throw new BadRequestException('This dispute is already closed');
    }
  }

  private roleFor(dispute: Dispute, orgId: string): 'buyer' | 'seller' {
    return dispute.buyer_org_id === orgId ? 'buyer' : 'seller';
  }

  private messages(dispute: Dispute): DisputeMessage[] {
    return Array.isArray(dispute.messages) ? dispute.messages : [];
  }

  private message(
    user: any,
    role: 'buyer' | 'seller' | 'platform',
    message: string,
  ): DisputeMessage {
    return {
      id: randomUUID(),
      author_user_id: user.id || '',
      author_org_id: user.organization_id || '',
      author_role: role,
      message,
      created_at: new Date().toISOString(),
    };
  }

  private systemMessage(
    message: string,
    authorOrgId: string,
    role: 'buyer' | 'seller' | 'platform' = 'platform',
  ): DisputeMessage {
    return {
      id: randomUUID(),
      author_user_id: '',
      author_org_id: authorOrgId,
      author_role: role,
      message,
      created_at: new Date().toISOString(),
    };
  }

  private nextNumber(): string {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `DSP-${stamp}-${randomUUID().slice(0, 6).toUpperCase()}`;
  }

  private reasonLabel(value: string): string {
    return String(value || 'issue')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }

  private resolutionLabel(value: string): string {
    return this.reasonLabel(value);
  }

  private async audit(
    action: string,
    dispute: Dispute,
    user: any,
    metadata?: Record<string, any>,
  ): Promise<void> {
    try {
      await this.auditService.log({
        organization_id: dispute.buyer_org_id,
        actor_user_id: user?.id,
        action,
        resource_type: 'dispute',
        resource_id: dispute.id,
        metadata: {
          dispute_number: dispute.dispute_number,
          order_id: dispute.order_id,
          ...(metadata || {}),
        },
      });
    } catch (error) {
      this.logger.warn(`Dispute audit failed: ${String(error)}`);
    }
  }

  private async notifyOrg(
    orgId: string,
    title: string,
    body: string,
    disputeId: string,
  ): Promise<void> {
    try {
      const users = await this.userRepo.find({
        where: {
          organization_id: orgId,
          status: 'active',
          role: In(WORKSPACE_ROLES),
        },
        take: 10,
      });
      for (const member of users) {
        await this.notificationService.createNotification({
          user_id: member.id,
          type: 'dispute',
          title,
          body,
          priority: 'high',
          action_data: { dispute_id: disputeId, action: `/workspace/disputes?dispute=${disputeId}` },
        });
      }
    } catch (error) {
      this.logger.warn(`Dispute notification failed: ${String(error)}`);
    }
  }

  private async notifyPlatformTeam(dispute: Dispute): Promise<void> {
    try {
      const staff = await this.userRepo.find({
        where: { role: In([...PLATFORM_OPERATIONS_ROLES]) },
        take: 20,
      });
      for (const member of staff) {
        await this.notificationService.createNotification({
          user_id: member.id,
          type: 'dispute',
          title: 'Dispute needs platform review',
          body: `${dispute.dispute_number}: ${dispute.product_name}`,
          priority: 'high',
          action_data: { dispute_id: dispute.id, action: `/admin/disputes?dispute=${dispute.id}` },
        });
      }
    } catch (error) {
      this.logger.warn(
        `Platform dispute notification failed: ${String(error)}`,
      );
    }
  }

  private async statusCounts(): Promise<Record<string, number>> {
    const counts: Record<string, number> = {
      open: 0,
      seller_responded: 0,
      under_review: 0,
      resolved: 0,
      rejected: 0,
      closed: 0,
    };
    const rows = await this.disputeRepo
      .createQueryBuilder('dispute')
      .select('dispute.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('dispute.status')
      .getRawMany();
    for (const row of rows) {
      counts[row.status] = Number(row.count) || 0;
    }
    return counts;
  }

  private summary(row: Dispute, viewerOrgId: string): any {
    const messages = this.messages(row);
    return {
      ...row,
      messages: undefined,
      proposal_history: undefined,
      settlement_history: undefined,
      viewer_role: row.buyer_org_id === viewerOrgId ? 'buyer' : 'seller',
      message_count: messages.length,
      last_message: messages[messages.length - 1] || null,
    };
  }

  private toWorkspaceDto(row: Dispute, viewerOrgId: string): any {
    return {
      ...row,
      viewer_role: row.buyer_org_id === viewerOrgId ? 'buyer' : 'seller',
      message_count: this.messages(row).length,
    };
  }

  private toAdminDto(row: Dispute): any {
    return {
      ...row,
      viewer_role: 'platform',
      message_count: this.messages(row).length,
    };
  }
}
