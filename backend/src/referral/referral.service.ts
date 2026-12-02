import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { DataSource, Repository } from 'typeorm';

import { Referral, ReferralEvent, ReferralProgram } from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  attributionDeadline,
  canQualify,
  computeReward,
  isSelfReferral,
  isWithinAttribution,
  leaderboard,
  referralCode,
  referralStats,
  round2,
} from './referral-math.util';

export interface ReferralActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/**
 * Enterprise referral and affiliate engine. Programmes are governed, referrals
 * carry an attribution window, qualification is gated on a minimum order value,
 * self-referral and per-programme reward caps are enforced, and rewards are
 * computed from the programme policy before they are issued.
 */
@Injectable()
export class ReferralService {
  private readonly logger = new Logger(ReferralService.name);

  constructor(
    @InjectRepository(ReferralProgram)
    private readonly programs: Repository<ReferralProgram>,
    @InjectRepository(Referral)
    private readonly referrals: Repository<Referral>,
    @InjectRepository(ReferralEvent)
    private readonly events: Repository<ReferralEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): ReferralActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: ReferralActor,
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
      this.logger.warn(`Referral audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`Referral event ${topic} failed: ${String(error)}`);
    }
  }

  private async recordEvent(
    organizationId: string,
    actorId: string,
    entityType: string,
    entityId: string,
    action: string,
    detail?: string,
  ): Promise<void> {
    const event = this.events.create({
      organizationId,
      entityType,
      entityId,
      action,
      detail: detail || null,
      actorId,
    });
    await this.events.save(event);
  }

  private programOrThrow(organizationId: string, id: string) {
    return this.programs.findOne({ where: { id, organizationId } }).then((p) => {
      if (!p) throw new NotFoundException('Referral programme not found');
      return p;
    });
  }

  private referralOrThrow(organizationId: string, id: string) {
    return this.referrals.findOne({ where: { id, organizationId } }).then((r) => {
      if (!r) throw new NotFoundException('Referral not found');
      return r;
    });
  }

  private generateCode(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = randomBytes(10);
    let out = '';
    for (let i = 0; i < 10; i += 1) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return `REF-${out.slice(0, 5)}-${out.slice(5, 10)}`;
  }

  private async uniqueCode(): Promise<string> {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const code = this.generateCode();
      const clash = await this.referrals.findOne({ where: { code } });
      if (!clash) return code;
    }
    throw new ConflictException('Unable to allocate a unique referral code');
  }

  // --------------------------------------------------------------- Programmes

  async createProgram(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    const name = String(input.name || '').trim();
    if (!code) throw new BadRequestException('code is required');
    if (!name) throw new BadRequestException('name is required');
    const duplicate = await this.programs.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Programme code ${code} already exists`);
    const program = this.programs.create({
      organizationId,
      code,
      name,
      type: input.type === 'affiliate' ? 'affiliate' : 'referral',
      rewardType: ['credit', 'cash', 'gift_card', 'percentage'].includes(input.reward_type)
        ? input.reward_type
        : 'credit',
      rewardAmount: round2(Number(input.reward_amount) || 0),
      currency: String(input.currency || 'USD').toUpperCase(),
      minQualifyingAmount: round2(Number(input.min_qualifying_amount) || 0),
      attributionDays: Number.isFinite(Number(input.attribution_days))
        ? Math.max(0, Math.trunc(Number(input.attribution_days)))
        : 30,
      blockSelfReferral:
        input.block_self_referral === undefined ? true : Boolean(input.block_self_referral),
      maxRewards: Math.max(0, Math.trunc(Number(input.max_rewards) || 0)),
      status: 'draft',
      notes: input.notes || null,
    } as ReferralProgram);
    const saved = await this.programs.save(program);
    await this.recordEvent(organizationId, actor.id, 'program', saved.id, 'created', code);
    await this.log(actor, 'referral.program.created', 'referral_program', saved.id, { code });
    return saved;
  }

  async listPrograms(organizationId: string, status?: string) {
    const qb = this.programs
      .createQueryBuilder('p')
      .where('p.organization_id = :organizationId', { organizationId });
    if (status && status !== 'all') qb.andWhere('p.status = :status', { status });
    return qb.orderBy('p.created_at', 'DESC').getMany();
  }

  async getProgram(organizationId: string, id: string) {
    return this.programOrThrow(organizationId, id);
  }

  async updateProgram(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const program = await this.programOrThrow(organizationId, id);
    if (program.status === 'closed') {
      throw new BadRequestException('A closed programme is read-only');
    }
    const whitelist: string[] = [
      'name', 'reward_type', 'reward_amount', 'min_qualifying_amount',
      'attribution_days', 'block_self_referral', 'max_rewards', 'notes',
    ];
    const changed: string[] = [];
    for (const key of whitelist) {
      if (input[key] !== undefined) {
        (program as any)[key] = input[key];
        changed.push(key);
      }
    }
    const saved = await this.programs.save(program);
    await this.recordEvent(organizationId, actor.id, 'program', id, 'updated', changed.join(','));
    await this.log(actor, 'referral.program.updated', 'referral_program', id, { changed });
    return saved;
  }

  async setProgramStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const program = await this.programOrThrow(organizationId, id);
    if (!['draft', 'active', 'paused', 'closed'].includes(status)) {
      throw new BadRequestException('Invalid programme status');
    }
    if (program.status === status) return program;
    program.status = status as any;
    const saved = await this.programs.save(program);
    await this.recordEvent(organizationId, actor.id, 'program', id, 'status', status);
    await this.log(actor, 'referral.program.status_changed', 'referral_program', id, { status });
    await this.emit(organizationId, 'referral.program.status_changed', {
      program_id: id,
      status,
    });
    return saved;
  }

  // ---------------------------------------------------------------- Referrals

  async createReferral(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const program = await this.programOrThrow(organizationId, input.program_id);
    if (program.status !== 'active') {
      throw new BadRequestException('Referrals can only be created against an active programme');
    }
    const referrerRef = String(input.referrer_ref || '').trim();
    if (!referrerRef) throw new BadRequestException('referrer_ref is required');
    const referredRef = String(input.referred_ref || '').trim() || null;
    if (program.blockSelfReferral && referredRef && isSelfReferral(referrerRef, referredRef)) {
      throw new BadRequestException('Self-referral is blocked for this programme');
    }
    if (program.maxRewards > 0) {
      const rewarded = await this.referrals.count({
        where: { organizationId, programId: program.id, status: 'rewarded' as any },
      });
      if (rewarded >= program.maxRewards) {
        throw new ConflictException(
          `Reward cap of ${program.maxRewards} reached for this programme`,
        );
      }
    }
    if (referredRef) {
      const duplicate = await this.referrals.findOne({
        where: { organizationId, programId: program.id, referredRef },
      });
      if (duplicate && ['pending', 'qualified'].includes(duplicate.status)) {
        throw new ConflictException('An active referral already exists for this referred party');
      }
    }
    const code = await this.uniqueCode();
    const referral = this.referrals.create({
      organizationId,
      programId: program.id,
      code,
      referrerRef,
      referrerName: input.referrer_name || null,
      referredRef,
      referredName: input.referred_name || null,
      status: 'pending',
      rewardAmount: 0,
      expiresAt: attributionDeadline(new Date(), program.attributionDays),
      notes: input.notes || null,
    });
    const saved = await this.referrals.save(referral);
    await this.recordEvent(organizationId, actor.id, 'referral', saved.id, 'created', code);
    await this.log(actor, 'referral.created', 'referral', saved.id, {
      program_id: program.id,
      referrer_ref: referrerRef,
    });
    await this.emit(organizationId, 'referral.created', {
      referral_id: saved.id,
      program_id: program.id,
      referrer_ref: referrerRef,
    });
    return saved;
  }

  async listReferrals(
    organizationId: string,
    filters: { status?: string; programId?: string; referrerRef?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.referrals
      .createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('r.status = :status', { status: filters.status });
    }
    if (filters.programId) qb.andWhere('r.program_id = :programId', { programId: filters.programId });
    if (filters.referrerRef) {
      qb.andWhere('r.referrer_ref = :referrerRef', { referrerRef: filters.referrerRef });
    }
    const [items, total] = await qb
      .orderBy('r.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return {
      items: items.map((referral) => ({
        ...referral,
        within_attribution: isWithinAttribution(referral.expiresAt),
      })),
      total,
      page,
      limit,
    };
  }

  async getReferral(organizationId: string, id: string) {
    const referral = await this.referralOrThrow(organizationId, id);
    const program = await this.programOrThrow(organizationId, referral.programId);
    const timeline = await this.events.find({
      where: { organizationId, entityType: 'referral', entityId: id },
      order: { createdAt: 'ASC' },
    });
    return {
      ...referral,
      within_attribution: isWithinAttribution(referral.expiresAt),
      program,
      timeline,
    };
  }

  async qualifyReferral(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    return this.dataSource.transaction(async (manager) => {
      const referral = await manager.findOne(Referral, { where: { id, organizationId } });
      if (!referral) throw new NotFoundException('Referral not found');
      if (referral.status !== 'pending') {
        throw new BadRequestException('Only a pending referral can be qualified');
      }
      if (!isWithinAttribution(referral.expiresAt)) {
        referral.status = 'expired';
        await manager.save(Referral, referral);
        throw new BadRequestException('The attribution window has closed for this referral');
      }
      const program = await manager.findOne(ReferralProgram, {
        where: { id: referral.programId, organizationId },
      });
      if (!program) throw new NotFoundException('Referral programme not found');
      const amount = round2(Number(input.qualifying_amount) || 0);
      if (!canQualify(amount, Number(program.minQualifyingAmount))) {
        throw new BadRequestException(
          `Order value must be at least ${program.minQualifyingAmount} to qualify`,
        );
      }
      const { reward } = computeReward(program.rewardType, Number(program.rewardAmount), amount);
      referral.status = 'qualified';
      referral.qualifyingOrderRef = String(input.qualifying_order_ref || '').trim() || null;
      referral.qualifyingAmount = amount;
      referral.rewardAmount = reward;
      await manager.save(Referral, referral);
      await manager.save(
        ReferralEvent,
        manager.create(ReferralEvent, {
          organizationId,
          entityType: 'referral',
          entityId: id,
          action: 'qualified',
          detail: `order ${referral.qualifyingOrderRef || ''} · ${amount}`,
          actorId: actor.id,
        }),
      );
      await this.log(actor, 'referral.qualified', 'referral', id, {
        qualifying_amount: amount,
        reward,
      });
      await this.emit(organizationId, 'referral.qualified', {
        referral_id: id,
        qualifying_amount: amount,
        reward,
      });
      return referral;
    });
  }

  async rewardReferral(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    return this.dataSource.transaction(async (manager) => {
      const referral = await manager.findOne(Referral, { where: { id, organizationId } });
      if (!referral) throw new NotFoundException('Referral not found');
      if (referral.status !== 'qualified') {
        throw new BadRequestException('Only a qualified referral can be rewarded');
      }
      referral.status = 'rewarded';
      referral.rewardedAt = new Date();
      await manager.save(Referral, referral);
      await manager.save(
        ReferralEvent,
        manager.create(ReferralEvent, {
          organizationId,
          entityType: 'referral',
          entityId: id,
          action: 'rewarded',
          detail: `reward ${referral.rewardAmount}`,
          actorId: actor.id,
        }),
      );
      await this.log(actor, 'referral.rewarded', 'referral', id, {
        reward: referral.rewardAmount,
        referrer_ref: referral.referrerRef,
      });
      await this.emit(organizationId, 'referral.rewarded', {
        referral_id: id,
        reward: referral.rewardAmount,
        referrer_ref: referral.referrerRef,
      });
      return referral;
    });
  }

  async rejectReferral(userId: string, organizationId: string, id: string, reason: string) {
    const actor = this.actor(userId, organizationId);
    const referral = await this.referralOrThrow(organizationId, id);
    if (!['pending', 'qualified'].includes(referral.status)) {
      throw new BadRequestException('This referral is already closed');
    }
    if (!String(reason || '').trim()) {
      throw new BadRequestException('A rejection reason is required');
    }
    referral.status = 'rejected';
    referral.rejectedReason = String(reason).trim();
    const saved = await this.referrals.save(referral);
    await this.recordEvent(organizationId, actor.id, 'referral', id, 'rejected', reason);
    await this.log(actor, 'referral.rejected', 'referral', id, { reason });
    return saved;
  }

  // ----------------------------------------------------------- Derived & stats

  async dashboard(organizationId: string, programId?: string) {
    const where = programId ? { organizationId, programId } : { organizationId };
    const referrals = await this.referrals.find({ where });
    return {
      stats: referralStats(
        referrals.map((referral) => ({
          status: referral.status,
          reward_amount: Number(referral.rewardAmount),
          referrer_ref: referral.referrerRef,
        })),
      ),
      leaderboard: leaderboard(
        referrals.map((referral) => ({
          status: referral.status,
          reward_amount: Number(referral.rewardAmount),
          referrer_ref: referral.referrerRef,
        })),
      ),
    };
  }

  async listEvents(
    organizationId: string,
    filters: { entityType?: string; entityId?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 50));
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (filters.entityType) {
      qb.andWhere('e.entity_type = :entityType', { entityType: filters.entityType });
    }
    if (filters.entityId) qb.andWhere('e.entity_id = :entityId', { entityId: filters.entityId });
    const [items, total] = await qb
      .orderBy('e.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async exportReferralsCsv(organizationId: string, programId?: string) {
    const where = programId ? { organizationId, programId } : { organizationId };
    const referrals = await this.referrals.find({ where });
    const programs = await this.programs.find({ where: { organizationId } });
    const byId = new Map(programs.map((program) => [program.id, program]));
    const escape = (value: any) => {
      const text = value == null ? '' : String(value);
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const rows = [
      ['Referral', 'Programme', 'Referrer', 'Referred', 'Status', 'Qualifying amount', 'Reward', 'Rewarded at'],
      ...referrals.map((referral) => [
        referral.code,
        byId.get(referral.programId)?.code || referral.programId,
        referral.referrerRef,
        referral.referredRef || '',
        referral.status,
        round2(Number(referral.qualifyingAmount)),
        round2(Number(referral.rewardAmount)),
        referral.rewardedAt ? new Date(referral.rewardedAt).toISOString() : '',
      ]),
    ];
    return {
      filename: `referrals-${new Date().toISOString().slice(0, 10)}.csv`,
      mime_type: 'text/csv',
      content: rows.map((row) => row.map(escape).join(',')).join('\n'),
    };
  }

  async codeFor(organizationId: string, programId: string, sequence: number) {
    return referralCode('REF', sequence, new Date());
  }
}
