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

import {
  GiftCard,
  GiftCardProgram,
  GiftCardTransaction,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  cardNumber,
  denominationBreakdown,
  expiryState,
  issuanceFeasibility,
  isRedeemable,
  programStats,
  redeemBalance,
  round2,
} from './gift-card-math.util';

export interface GiftCardActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;
const MAX_BULK = 5000;

function addMonths(value: Date, months: number): Date {
  const result = new Date(value.getTime());
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + Math.max(0, Math.trunc(months)));
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

/**
 * Enterprise stored-value engine. Programmes are governed, cards carry a
 * unique secure code and a tenant-scoped balance, every balance change is an
 * append-only ledger row, and redemptions never drive a balance negative.
 */
@Injectable()
export class GiftCardService {
  private readonly logger = new Logger(GiftCardService.name);

  constructor(
    @InjectRepository(GiftCardProgram)
    private readonly programs: Repository<GiftCardProgram>,
    @InjectRepository(GiftCard)
    private readonly cards: Repository<GiftCard>,
    @InjectRepository(GiftCardTransaction)
    private readonly transactions: Repository<GiftCardTransaction>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): GiftCardActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: GiftCardActor,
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
      this.logger.warn(`Gift card audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`Gift card event ${topic} failed: ${String(error)}`);
    }
  }

  private async recordTx(
    organizationId: string,
    actorId: string,
    giftCardId: string,
    type: any,
    amount: number,
    balanceAfter: number,
    reference?: string,
    note?: string,
  ): Promise<void> {
    const tx = this.transactions.create({
      organizationId,
      giftCardId,
      type,
      amount: round2(amount),
      balanceAfter: round2(balanceAfter),
      reference: reference || null,
      actorId,
      note: note || null,
    });
    await this.transactions.save(tx);
  }

  private programOrThrow(organizationId: string, id: string) {
    return this.programs.findOne({ where: { id, organizationId } }).then((p) => {
      if (!p) throw new NotFoundException('Gift card programme not found');
      return p;
    });
  }

  private cardOrThrow(organizationId: string, id: string) {
    return this.cards.findOne({ where: { id, organizationId } }).then((c) => {
      if (!c) throw new NotFoundException('Gift card not found');
      return c;
    });
  }

  /** Cryptographically strong, ambiguous-character-free instrument code. */
  private generateCode(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = randomBytes(16);
    let out = '';
    for (let i = 0; i < 16; i += 1) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return `GC-${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8, 12)}-${out.slice(12, 16)}`;
  }

  private async uniqueCode(): Promise<string> {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const code = this.generateCode();
      const clash = await this.cards.findOne({ where: { code } });
      if (!clash) return code;
    }
    throw new ConflictException('Unable to allocate a unique card code');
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
      type: input.type === 'voucher' ? 'voucher' : 'gift_card',
      currency: String(input.currency || 'USD').toUpperCase(),
      defaultDenomination: round2(Number(input.default_denomination) || 0),
      expiryMonths: Number.isFinite(Number(input.expiry_months))
        ? Math.max(0, Math.trunc(Number(input.expiry_months)))
        : 24,
      allowPartial: input.allow_partial === undefined ? true : Boolean(input.allow_partial),
      allowTopup: Boolean(input.allow_topup),
      maxPerCustomer: Math.max(0, Math.trunc(Number(input.max_per_customer) || 0)),
      status: 'draft',
      notes: input.notes || null,
    });
    const saved = await this.programs.save(program);
    await this.log(actor, 'giftcard.program.created', 'gift_card_program', saved.id, { code });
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
      'name', 'default_denomination', 'expiry_months', 'allow_partial',
      'allow_topup', 'max_per_customer', 'notes',
    ];
    const changed: string[] = [];
    for (const key of whitelist) {
      if (input[key] !== undefined) {
        (program as any)[key] = input[key];
        changed.push(key);
      }
    }
    const saved = await this.programs.save(program);
    await this.log(actor, 'giftcard.program.updated', 'gift_card_program', id, { changed });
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
    if (!['draft', 'active', 'suspended', 'closed'].includes(status)) {
      throw new BadRequestException('Invalid programme status');
    }
    if (program.status === status) return program;
    program.status = status as any;
    const saved = await this.programs.save(program);
    await this.log(actor, 'giftcard.program.status_changed', 'gift_card_program', id, { status });
    await this.emit(organizationId, 'giftcard.program.status_changed', {
      program_id: id,
      status,
    });
    return saved;
  }

  // ------------------------------------------------------------------- Cards

  async issueCard(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const program = await this.programOrThrow(organizationId, input.program_id);
    if (program.status !== 'active') {
      throw new BadRequestException('Cards can only be issued against an active programme');
    }
    const denomination = round2(
      Number(input.denomination) || Number(program.defaultDenomination) || 0,
    );
    if (denomination <= 0) {
      throw new BadRequestException('A positive denomination is required');
    }
    if (program.maxPerCustomer > 0 && input.issued_to) {
      const active = await this.cards.count({
        where: {
          organizationId,
          issuedTo: String(input.issued_to),
          status: 'active' as any,
        },
      });
      if (active >= program.maxPerCustomer) {
        throw new ConflictException(
          `Per-customer limit of ${program.maxPerCustomer} active cards reached`,
        );
      }
    }
    const code = await this.uniqueCode();
    const expiresAt = input.expires_at
      ? new Date(input.expires_at)
      : Number(program.expiryMonths) > 0
        ? addMonths(new Date(), Number(program.expiryMonths))
        : null;
    const card = this.cards.create({
      organizationId,
      programId: program.id,
      code,
      status: 'issued',
      balance: denomination,
      denomination,
      currency: program.currency,
      issuedTo: input.issued_to || null,
      issuedToName: input.issued_to_name || null,
      expiresAt,
      notes: input.notes || null,
      version: 1,
    });
    const saved = await this.cards.save(card);
    await this.recordTx(organizationId, actor.id, saved.id, 'issue', denomination, denomination, code);
    await this.log(actor, 'giftcard.card.issued', 'gift_card', saved.id, {
      program_id: program.id,
      denomination,
    });
    await this.emit(organizationId, 'giftcard.card.issued', {
      card_id: saved.id,
      program_id: program.id,
      denomination,
      currency: program.currency,
    });
    return saved;
  }

  async bulkIssue(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const program = await this.programOrThrow(organizationId, input.program_id);
    if (program.status !== 'active') {
      throw new BadRequestException('Cards can only be issued against an active programme');
    }
    const count = Math.trunc(Number(input.count) || 0);
    if (count <= 0 || count > MAX_BULK) {
      throw new BadRequestException(`count must be between 1 and ${MAX_BULK}`);
    }
    const denomination = round2(
      Number(input.denomination) || Number(program.defaultDenomination) || 0,
    );
    if (denomination <= 0) {
      throw new BadRequestException('A positive denomination is required');
    }
    const expiresAt = input.expires_at
      ? new Date(input.expires_at)
      : Number(program.expiryMonths) > 0
        ? addMonths(new Date(), Number(program.expiryMonths))
        : null;
    const created: GiftCard[] = [];
    await this.dataSource.transaction(async (manager) => {
      for (let i = 0; i < count; i += 1) {
        const code = await this.uniqueCode();
        const card = manager.create(GiftCard, {
          organizationId,
          programId: program.id,
          code,
          status: 'issued',
          balance: denomination,
          denomination,
          currency: program.currency,
          issuedTo: input.issued_to || null,
          issuedToName: input.issued_to_name || null,
          expiresAt,
          version: 1,
        });
        const saved = await manager.save(GiftCard, card);
        created.push(saved);
        await manager.save(
          GiftCardTransaction,
          manager.create(GiftCardTransaction, {
            organizationId,
            giftCardId: saved.id,
            type: 'issue',
            amount: denomination,
            balanceAfter: denomination,
            reference: code,
            actorId: actor.id,
          }),
        );
      }
    });
    await this.log(actor, 'giftcard.card.bulk_issued', 'gift_card', program.id, {
      count: created.length,
      denomination,
    });
    await this.emit(organizationId, 'giftcard.card.bulk_issued', {
      program_id: program.id,
      count: created.length,
      denomination,
    });
    return {
      issued: created.length,
      total_value: round2(denomination * created.length),
      cards: created,
    };
  }

  async listCards(
    organizationId: string,
    filters: { status?: string; programId?: string; issuedTo?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.cards
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('c.status = :status', { status: filters.status });
    }
    if (filters.programId) qb.andWhere('c.program_id = :programId', { programId: filters.programId });
    if (filters.issuedTo) qb.andWhere('c.issued_to = :issuedTo', { issuedTo: filters.issuedTo });
    const [items, total] = await qb
      .orderBy('c.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return {
      items: items.map((card) => ({
        ...card,
        expiry_state: expiryState(card.expiresAt),
        redeemable: isRedeemable(card.status, card.expiresAt),
      })),
      total,
      page,
      limit,
    };
  }

  async getCard(organizationId: string, id: string) {
    const card = await this.cardOrThrow(organizationId, id);
    const ledger = await this.transactions.find({
      where: { organizationId, giftCardId: id },
      order: { createdAt: 'ASC' },
    });
    return {
      ...card,
      expiry_state: expiryState(card.expiresAt),
      redeemable: isRedeemable(card.status, card.expiresAt),
      ledger,
    };
  }

  async activateCard(userId: string, organizationId: string, id: string, note?: string) {
    const actor = this.actor(userId, organizationId);
    const card = await this.cardOrThrow(organizationId, id);
    if (card.status !== 'issued') {
      throw new BadRequestException('Only an issued card can be activated');
    }
    if (card.expiresAt && expiryState(card.expiresAt, new Date(), 0) === 'expired') {
      throw new BadRequestException('This card has already expired');
    }
    card.status = 'active';
    card.activatedAt = new Date();
    card.version += 1;
    const saved = await this.cards.save(card);
    await this.recordTx(organizationId, actor.id, id, 'activate', 0, Number(card.balance), card.code, note);
    await this.log(actor, 'giftcard.card.activated', 'gift_card', id);
    await this.emit(organizationId, 'giftcard.card.activated', { card_id: id });
    return saved;
  }

  async redeemCard(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    return this.dataSource.transaction(async (manager) => {
      const card = await manager.findOne(GiftCard, { where: { id, organizationId } });
      if (!card) throw new NotFoundException('Gift card not found');
      const program = await manager.findOne(GiftCardProgram, {
        where: { id: card.programId, organizationId },
      });
      const allowPartial = program ? program.allowPartial : true;
      if (!isRedeemable(card.status, card.expiresAt)) {
        throw new BadRequestException('This card is not redeemable in its current state');
      }
      const result = redeemBalance({
        balance: Number(card.balance),
        requested: Number(input.amount),
        allow_partial: allowPartial,
      });
      if (result.outcome === 'rejected') {
        throw new BadRequestException(
          allowPartial
            ? 'No balance available to redeem'
            : `Insufficient balance; partial redemption is disabled for this programme`,
        );
      }
      card.balance = result.remaining;
      card.version += 1;
      if (result.remaining === 0) {
        card.status = 'redeemed';
        card.redeemedAt = new Date();
      }
      await manager.save(GiftCard, card);
      await manager.save(
        GiftCardTransaction,
        manager.create(GiftCardTransaction, {
          organizationId,
          giftCardId: id,
          type: 'redeem',
          amount: result.applied,
          balanceAfter: result.remaining,
          reference: input.reference || null,
          actorId: actor.id,
          note: input.note || null,
        }),
      );
      await this.log(actor, 'giftcard.card.redeemed', 'gift_card', id, {
        applied: result.applied,
        remaining: result.remaining,
      });
      await this.emit(organizationId, 'giftcard.card.redeemed', {
        card_id: id,
        applied: result.applied,
        remaining: result.remaining,
        status: card.status,
      });
      return { ...result, card };
    });
  }

  async topUpCard(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    return this.dataSource.transaction(async (manager) => {
      const card = await manager.findOne(GiftCard, { where: { id, organizationId } });
      if (!card) throw new NotFoundException('Gift card not found');
      const program = await manager.findOne(GiftCardProgram, {
        where: { id: card.programId, organizationId },
      });
      if (!program || !program.allowTopup) {
        throw new BadRequestException('Top-ups are not permitted for this programme');
      }
      if (!['issued', 'active'].includes(card.status)) {
        throw new BadRequestException('Only an issued or active card can be topped up');
      }
      const amount = round2(Number(input.amount) || 0);
      if (amount <= 0) throw new BadRequestException('A positive amount is required');
      card.balance = round2(Number(card.balance) + amount);
      card.denomination = round2(Number(card.denomination) + amount);
      card.version += 1;
      await manager.save(GiftCard, card);
      await manager.save(
        GiftCardTransaction,
        manager.create(GiftCardTransaction, {
          organizationId,
          giftCardId: id,
          type: 'topup',
          amount,
          balanceAfter: card.balance,
          reference: input.reference || null,
          actorId: actor.id,
          note: input.note || null,
        }),
      );
      await this.log(actor, 'giftcard.card.topped_up', 'gift_card', id, { amount });
      await this.emit(organizationId, 'giftcard.card.topped_up', {
        card_id: id,
        amount,
        balance: card.balance,
      });
      return card;
    });
  }

  async setCardFrozen(userId: string, organizationId: string, id: string, freeze: boolean, note?: string) {
    const actor = this.actor(userId, organizationId);
    const card = await this.cardOrThrow(organizationId, id);
    if (freeze) {
      if (card.status !== 'active') {
        throw new BadRequestException('Only an active card can be frozen');
      }
      card.status = 'frozen';
    } else {
      if (card.status !== 'frozen') {
        throw new BadRequestException('Only a frozen card can be unfrozen');
      }
      card.status = 'active';
    }
    card.version += 1;
    const saved = await this.cards.save(card);
    await this.recordTx(organizationId, actor.id, id, freeze ? 'freeze' : 'unfreeze', 0, Number(card.balance), card.code, note);
    await this.log(actor, freeze ? 'giftcard.card.frozen' : 'giftcard.card.unfrozen', 'gift_card', id);
    return saved;
  }

  async voidCard(userId: string, organizationId: string, id: string, reason: string) {
    const actor = this.actor(userId, organizationId);
    const card = await this.cardOrThrow(organizationId, id);
    if (['void', 'redeemed', 'expired'].includes(card.status)) {
      throw new BadRequestException('This card can no longer be voided');
    }
    if (!String(reason || '').trim()) {
      throw new BadRequestException('A void reason is required');
    }
    const remaining = round2(Number(card.balance));
    card.status = 'void';
    card.voidedAt = new Date();
    card.voidReason = String(reason).trim();
    card.balance = 0;
    card.version += 1;
    const saved = await this.cards.save(card);
    await this.recordTx(organizationId, actor.id, id, 'void', remaining, 0, card.code, reason);
    await this.log(actor, 'giftcard.card.voided', 'gift_card', id, { reason, remaining });
    await this.emit(organizationId, 'giftcard.card.voided', { card_id: id, remaining });
    return saved;
  }

  // ----------------------------------------------------------- Derived & stats

  async programDashboard(organizationId: string, programId?: string) {
    const where = programId ? { organizationId, programId } : { organizationId };
    const cards = await this.cards.find({ where });
    return {
      stats: programStats(
        cards.map((card) => ({
          status: card.status,
          balance: Number(card.balance),
          denomination: Number(card.denomination),
          currency: card.currency,
        })),
      ),
      denominations: denominationBreakdown(
        cards.map((card) => ({
          status: card.status,
          balance: Number(card.balance),
          denomination: Number(card.denomination),
          currency: card.currency,
        })),
      ),
    };
  }

  async expiringCards(organizationId: string, noticeDays = 30) {
    const cards = await this.cards.find({ where: { organizationId } });
    return cards
      .filter((card) => !['redeemed', 'void'].includes(card.status))
      .map((card) => ({
        id: card.id,
        code: card.code,
        balance: Number(card.balance),
        expires_at: card.expiresAt,
        state: expiryState(card.expiresAt, new Date(), noticeDays),
      }))
      .filter((row) => row.state !== 'valid')
      .sort(
        (a, b) =>
          new Date(a.expires_at || 0).getTime() - new Date(b.expires_at || 0).getTime(),
      );
  }

  async listTransactions(
    organizationId: string,
    filters: { giftCardId?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 50));
    const qb = this.transactions
      .createQueryBuilder('t')
      .where('t.organization_id = :organizationId', { organizationId });
    if (filters.giftCardId) {
      qb.andWhere('t.gift_card_id = :giftCardId', { giftCardId: filters.giftCardId });
    }
    const [items, total] = await qb
      .orderBy('t.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  simulateRedemption(input: { balance: number; requested: number; allow_partial?: boolean }) {
    return redeemBalance({
      balance: input.balance,
      requested: input.requested,
      allow_partial: input.allow_partial === undefined ? true : Boolean(input.allow_partial),
    });
  }

  checkIssuance(input: { budget: number; denomination: number; requested: number }) {
    return issuanceFeasibility(input.budget, input.denomination, input.requested);
  }

  async exportCardsCsv(organizationId: string, programId?: string) {
    const where = programId ? { organizationId, programId } : { organizationId };
    const cards = await this.cards.find({ where });
    const programs = await this.programs.find({ where: { organizationId } });
    const byId = new Map(programs.map((program) => [program.id, program]));
    const escape = (value: any) => {
      const text = value == null ? '' : String(value);
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const rows = [
      ['Card', 'Programme', 'Status', 'Balance', 'Denomination', 'Currency', 'Issued to', 'Expires'],
      ...cards.map((card) => [
        card.code,
        byId.get(card.programId)?.code || card.programId,
        card.status,
        round2(Number(card.balance)),
        round2(Number(card.denomination)),
        card.currency,
        card.issuedTo || '',
        card.expiresAt ? new Date(card.expiresAt).toISOString().slice(0, 10) : '',
      ]),
    ];
    return {
      filename: `gift-cards-${new Date().toISOString().slice(0, 10)}.csv`,
      mime_type: 'text/csv',
      content: rows.map((row) => row.map(escape).join(',')).join('\n'),
    };
  }

  async cardByCode(organizationId: string, code: string) {
    const card = await this.cards.findOne({ where: { organizationId, code } });
    if (!card) throw new NotFoundException('Gift card not found');
    return this.getCard(organizationId, card.id);
  }
}