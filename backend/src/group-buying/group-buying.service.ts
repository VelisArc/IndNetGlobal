import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { LessThanOrEqual, Not, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import {
  GroupPool,
  GroupPoolParticipant,
  PoolStatus,
  PoolTier,
} from './entities/group-pool.entity';
import {
  CreatePoolDto,
  JoinPoolDto,
  UpdatePoolDto,
} from './dto/group-buying.dto';

export interface PoolWithProgress extends GroupPool {
  progress_pct: number;
  participant_count: number;
  current_unit_price: number;
}

@Injectable()
export class GroupBuyingService {
  private readonly logger = new Logger(GroupBuyingService.name);

  constructor(
    @InjectRepository(GroupPool)
    private readonly poolRepo: Repository<GroupPool>,
    @InjectRepository(GroupPoolParticipant)
    private readonly participantRepo: Repository<GroupPoolParticipant>,
  ) {}

  // ---------------------------------------------------------------- helpers

  private async mustGetPool(orgId: string, id: string): Promise<GroupPool> {
    const pool = await this.poolRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!pool) throw new NotFoundException('Group-buying pool not found');
    return pool;
  }

  /** Public read: any org may view an open pool (marketplace browsing). */
  private async mustGetPoolAny(id: string): Promise<GroupPool> {
    const pool = await this.poolRepo.findOne({ where: { id } });
    if (!pool) throw new NotFoundException('Group-buying pool not found');
    return pool;
  }

  private async nextPoolNumber(orgId: string): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `GB-${year}-`;
    const last = await this.poolRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId })
      .andWhere('p.pool_number LIKE :prefix', { prefix: `${prefix}%` })
      .orderBy('p.pool_number', 'DESC')
      .getOne();
    let seq = 1;
    if (last) {
      const tail = parseInt(last.pool_number.slice(prefix.length), 10);
      if (!Number.isNaN(tail)) seq = tail + 1;
    }
    return `${prefix}${String(seq).padStart(5, '0')}`;
  }

  /** Highest tier whose min_qty is reached by `totalQty`; else base price. */
  priceForQuantity(pool: GroupPool, totalQty: number): number {
    const tiers = (pool.tiers ?? [])
      .slice()
      .sort((a, b) => a.min_qty - b.min_qty);
    let price = Number(pool.base_unit_price);
    for (const tier of tiers) {
      if (totalQty >= tier.min_qty) price = Number(tier.unit_price);
    }
    return price;
  }

  private progressOf(pool: GroupPool): number {
    if (pool.target_quantity <= 0) return 0;
    return Math.min(
      100,
      Math.round((pool.committed_quantity / pool.target_quantity) * 1000) / 10,
    );
  }

  async withProgress(pool: GroupPool): Promise<PoolWithProgress> {
    const participantCount = await this.participantRepo.count({
      where: { pool_id: pool.id, status: 'committed' },
    });
    return {
      ...pool,
      progress_pct: this.progressOf(pool),
      participant_count: participantCount,
      current_unit_price: this.priceForQuantity(
        pool,
        pool.committed_quantity,
      ),
    };
  }

  // ------------------------------------------------------------- lifecycle

  async createPool(
    orgId: string,
    userId: string | null,
    dto: CreatePoolDto,
  ): Promise<GroupPool> {
    const startsAt = dto.starts_at ? new Date(dto.starts_at) : null;
    const endsAt = dto.ends_at ? new Date(dto.ends_at) : null;
    if (startsAt && endsAt && endsAt.getTime() <= startsAt.getTime()) {
      throw new BadRequestException('ends_at must be after starts_at');
    }
    const pool = await this.poolRepo.save(
      this.poolRepo.create({
        id: randomUUID(),
        organization_id: orgId,
        pool_number: await this.nextPoolNumber(orgId),
        title: dto.title,
        description: dto.description ?? '',
        product_id: dto.product_id ?? null,
        product_name: dto.product_name,
        product_sku: dto.product_sku ?? '',
        category: dto.category ?? '',
        unit: dto.unit ?? 'pcs',
        currency: dto.currency ?? 'INR',
        base_unit_price: dto.base_unit_price,
        tiers: (dto.tiers ?? []) as PoolTier[],
        target_quantity: dto.target_quantity,
        min_commit_per_org: dto.min_commit_per_org ?? 1,
        max_participants: dto.max_participants ?? null,
        status: 'draft',
        starts_at: startsAt,
        ends_at: endsAt,
        delivery_location: dto.delivery_location ?? '',
        incoterms: dto.incoterms ?? 'DAP',
        payment_terms: dto.payment_terms ?? 'Net 30',
        notes: dto.notes ?? '',
        created_by: userId,
      }),
    );
    return pool;
  }

  async updatePool(
    orgId: string,
    id: string,
    dto: UpdatePoolDto,
  ): Promise<GroupPool> {
    const pool = await this.mustGetPool(orgId, id);
    if (pool.status !== 'draft') {
      throw new BadRequestException('Only draft pools can be edited');
    }
    if (dto.title !== undefined) pool.title = dto.title;
    if (dto.description !== undefined) pool.description = dto.description;
    if (dto.base_unit_price !== undefined) pool.base_unit_price = dto.base_unit_price;
    if (dto.tiers !== undefined) pool.tiers = dto.tiers as PoolTier[];
    if (dto.target_quantity !== undefined) {
      if (dto.target_quantity < pool.committed_quantity) {
        throw new BadRequestException(
          'target_quantity cannot be below already committed quantity',
        );
      }
      pool.target_quantity = dto.target_quantity;
    }
    if (dto.ends_at !== undefined) {
      pool.ends_at = new Date(dto.ends_at);
      if (pool.starts_at && pool.ends_at.getTime() <= pool.starts_at.getTime()) {
        throw new BadRequestException('ends_at must be after starts_at');
      }
    }
    if (dto.delivery_location !== undefined) pool.delivery_location = dto.delivery_location;
    if (dto.notes !== undefined) pool.notes = dto.notes;
    return this.poolRepo.save(pool);
  }

  async publishPool(orgId: string, id: string): Promise<GroupPool> {
    const pool = await this.mustGetPool(orgId, id);
    if (pool.status !== 'draft') {
      throw new BadRequestException('Only draft pools can be published');
    }
    pool.status = 'open';
    pool.published_at = new Date();
    if (!pool.starts_at) pool.starts_at = new Date();
    return this.poolRepo.save(pool);
  }

  async cancelPool(
    orgId: string,
    id: string,
    reason?: string,
  ): Promise<GroupPool> {
    const pool = await this.mustGetPool(orgId, id);
    if (['fulfilled', 'cancelled', 'expired'].includes(pool.status)) {
      throw new BadRequestException('Pool is already finished');
    }
    pool.status = 'cancelled';
    pool.cancelled_at = new Date();
    pool.cancel_reason = reason ?? null;
    return this.poolRepo.save(pool);
  }

  /** Host locks the pool once the target is reached (or manually early). */
  async lockPool(orgId: string, id: string): Promise<GroupPool> {
    const pool = await this.mustGetPool(orgId, id);
    if (pool.status !== 'open') {
      throw new BadRequestException('Only open pools can be locked');
    }
    pool.status = 'locked';
    pool.locked_at = new Date();
    return this.poolRepo.save(pool);
  }

  async fulfillPool(orgId: string, id: string): Promise<GroupPool> {
    const pool = await this.mustGetPool(orgId, id);
    if (!['open', 'locked'].includes(pool.status)) {
      throw new BadRequestException('Only open or locked pools can be fulfilled');
    }
    pool.status = 'fulfilled';
    pool.fulfilled_at = new Date();
    await this.participantRepo.update(
      { pool_id: id, status: 'committed' },
      { status: 'fulfilled' },
    );
    return this.poolRepo.save(pool);
  }

  // -------------------------------------------------------------- queries

  async listPools(
    orgId: string,
    query: { status?: string; scope?: 'mine' | 'marketplace'; page?: number; limit?: number },
  ): Promise<{ items: PoolWithProgress[]; total: number }> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const qb = this.poolRepo.createQueryBuilder('p');
    if (query.scope === 'marketplace') {
      qb.where('p.status = :open', { open: 'open' });
      if (query.status) qb.andWhere('p.status = :status', { status: query.status });
    } else {
      qb.where('p.organization_id = :orgId', { orgId });
      if (query.status) qb.andWhere('p.status = :status', { status: query.status });
    }
    qb.orderBy('p.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    const [pools, total] = await qb.getManyAndCount();
    const items: PoolWithProgress[] = [];
    for (const pool of pools) items.push(await this.withProgress(pool));
    return { items, total };
  }

  async getPool(orgId: string, id: string): Promise<PoolWithProgress> {
    return this.withProgress(await this.mustGetPoolAny(id));
  }

  // ---------------------------------------------------------- participation

  async joinPool(
    orgId: string,
    id: string,
    userId: string | null,
    dto: JoinPoolDto,
    orgName?: string,
  ): Promise<GroupPoolParticipant> {
    const pool = await this.mustGetPoolAny(id);
    if (pool.status !== 'open') {
      throw new BadRequestException('Pool is not open for commitments');
    }
    if (pool.ends_at && new Date(pool.ends_at).getTime() <= Date.now()) {
      throw new BadRequestException('Pool has expired');
    }
    if (pool.organization_id === orgId) {
      throw new BadRequestException('Host organisation cannot join its own pool');
    }
    if (dto.committed_quantity < pool.min_commit_per_org) {
      throw new BadRequestException(
        `Minimum commitment for this pool is ${pool.min_commit_per_org} ${pool.unit}`,
      );
    }

    const existing = await this.participantRepo.findOne({
      where: { pool_id: id, organization_id: orgId },
    });
    if (existing && existing.status === 'committed') {
      throw new ConflictException('Your organisation already committed to this pool');
    }

    if (pool.max_participants !== null) {
      const activeCount = await this.participantRepo.count({
        where: { pool_id: id, status: 'committed' },
      });
      if (activeCount >= pool.max_participants && !existing) {
        throw new ConflictException('Pool has reached its participant cap');
      }
    }

    // Price locked at join time based on total quantity after this commit.
    const totalAfter = pool.committed_quantity + dto.committed_quantity;
    const unitPrice = this.priceForQuantity(pool, totalAfter);
    const totalAmount = Number((unitPrice * dto.committed_quantity).toFixed(2));

    const participant = existing
      ? await this.participantRepo.save({
          ...existing,
          status: 'committed',
          committed_quantity: dto.committed_quantity,
          unit_price_at_commit: unitPrice,
          total_amount: totalAmount,
          participant_org_name: dto.participant_org_name ?? existing.participant_org_name,
          joined_at: new Date(),
          withdrawn_at: null,
        })
      : await this.participantRepo.save(
          this.participantRepo.create({
            id: randomUUID(),
            pool_id: id,
            organization_id: orgId,
            participant_org_name: dto.participant_org_name ?? orgName ?? '',
            committed_quantity: dto.committed_quantity,
            unit_price_at_commit: unitPrice,
            total_amount: totalAmount,
            status: 'committed',
            joined_at: new Date(),
            created_by: userId,
          }),
        );

    pool.committed_quantity = totalAfter;
    // Auto-lock when the target is reached.
    if (pool.committed_quantity >= pool.target_quantity && pool.status === 'open') {
      pool.status = 'locked';
      pool.locked_at = new Date();
    }
    await this.poolRepo.save(pool);

    return participant;
  }

  async updateCommitment(
    orgId: string,
    id: string,
    dto: JoinPoolDto,
  ): Promise<GroupPoolParticipant> {
    const pool = await this.mustGetPoolAny(id);
    if (pool.status !== 'open') {
      throw new BadRequestException('Pool is not open for changes');
    }
    const participant = await this.participantRepo.findOne({
      where: { pool_id: id, organization_id: orgId, status: 'committed' },
    });
    if (!participant) throw new NotFoundException('No active commitment found');
    if (dto.committed_quantity < pool.min_commit_per_org) {
      throw new BadRequestException(
        `Minimum commitment for this pool is ${pool.min_commit_per_org} ${pool.unit}`,
      );
    }
    const delta = dto.committed_quantity - participant.committed_quantity;
    const totalAfter = pool.committed_quantity + delta;
    if (totalAfter < 0) {
      throw new BadRequestException('Commitment cannot make pool total negative');
    }
    participant.committed_quantity = dto.committed_quantity;
    participant.unit_price_at_commit = this.priceForQuantity(pool, totalAfter);
    participant.total_amount = Number(
      (Number(participant.unit_price_at_commit) * dto.committed_quantity).toFixed(2),
    );
    pool.committed_quantity = totalAfter;
    if (pool.committed_quantity >= pool.target_quantity && pool.status === 'open') {
      pool.status = 'locked';
      pool.locked_at = new Date();
    }
    await this.poolRepo.save(pool);
    return this.participantRepo.save(participant);
  }

  async leavePool(orgId: string, id: string): Promise<GroupPoolParticipant> {
    const pool = await this.mustGetPoolAny(id);
    if (pool.status !== 'open') {
      throw new BadRequestException('Pool is not open; commitments are locked in');
    }
    const participant = await this.participantRepo.findOne({
      where: { pool_id: id, organization_id: orgId, status: 'committed' },
    });
    if (!participant) throw new NotFoundException('No active commitment found');
    participant.status = 'withdrawn';
    participant.withdrawn_at = new Date();
    pool.committed_quantity = Math.max(
      0,
      pool.committed_quantity - participant.committed_quantity,
    );
    await this.poolRepo.save(pool);
    return this.participantRepo.save(participant);
  }

  async listParticipants(poolId: string): Promise<GroupPoolParticipant[]> {
    await this.mustGetPoolAny(poolId);
    return this.participantRepo.find({
      where: { pool_id: poolId },
      order: { joined_at: 'ASC' },
    });
  }

  async myParticipation(
    orgId: string,
    pool_id: string,
  ): Promise<GroupPoolParticipant | null> {
    await this.mustGetPoolAny(pool_id);
    return this.participantRepo.findOne({
      where: { pool_id: pool_id, organization_id: orgId },
    });
  }

  async myPools(
    orgId: string,
    query: { status?: string; page?: number; limit?: number },
  ): Promise<{ items: PoolWithProgress[]; total: number }> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const qb = this.participantRepo
      .createQueryBuilder('pt')
      .innerJoin(GroupPool, 'p', 'p.id = pt.pool_id')
      .where('pt.organization_id = :orgId', { orgId })
      .andWhere('pt.status != :withdrawn', { withdrawn: 'withdrawn' });
    if (query.status) qb.andWhere('p.status = :status', { status: query.status });
    qb.orderBy('pt.joined_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    const [rows, total] = await qb.getManyAndCount();
    const items: PoolWithProgress[] = [];
    for (const row of rows) {
      const pool = await this.poolRepo.findOne({ where: { id: row.pool_id } });
      if (pool) items.push(await this.withProgress(pool));
    }
    return { items, total };
  }

  // ------------------------------------------------------------ scheduler

  /** Hourly: expire open pools whose ends_at has passed. */
  @Cron(CronExpression.EVERY_HOUR)
  async expireStalePools(): Promise<void> {
    const stale = await this.poolRepo.find({
      where: { status: 'open', ends_at: LessThanOrEqual(new Date()) },
    });
    for (const pool of stale) {
      pool.status = 'expired';
      await this.poolRepo.save(pool);
      this.logger.log(`Pool ${pool.pool_number} expired`);
    }
  }

  /** Housekeeping helper kept for symmetry with other modules. */
  async countOpenPoolsExcluding(orgId: string): Promise<number> {
    return this.poolRepo.count({
      where: { status: 'open', organization_id: Not(orgId) },
    });
  }
}
