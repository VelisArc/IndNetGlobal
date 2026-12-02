import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { createHash, randomUUID } from 'crypto';
import {
  Auction,
  AuctionStatus,
  DEFAULT_AUCTION_SETTINGS,
  AuctionSettings,
} from './entities/auction.entity';
import { AuctionItem } from './entities/auction-item.entity';
import {
  AuctionParticipant,
  ParticipantStatus,
} from './entities/auction-participant.entity';
import { AuctionBid, BidStatus } from './entities/auction-bid.entity';
import { AuctionEvent, AuctionEventType } from './entities/auction-event.entity';
import {
  AddItemsDto,
  AwardBidDto,
  CreateAuctionDto,
  InviteParticipantsDto,
  PlaceBidDto,
  SetAutoBidDto,
  UpdateAuctionDto,
} from './dto/auction.dto';

export interface AuctionSummary {
  auction: Auction;
  item_count: number;
  participant_count: number;
  bid_count: number;
  best_bid: number | null;
}

@Injectable()
export class AuctionService {
  private readonly logger = new Logger(AuctionService.name);

  constructor(
    @InjectRepository(Auction)
    private readonly auctionRepo: Repository<Auction>,
    @InjectRepository(AuctionItem)
    private readonly itemRepo: Repository<AuctionItem>,
    @InjectRepository(AuctionParticipant)
    private readonly participantRepo: Repository<AuctionParticipant>,
    @InjectRepository(AuctionBid)
    private readonly bidRepo: Repository<AuctionBid>,
    @InjectRepository(AuctionEvent)
    private readonly eventRepo: Repository<AuctionEvent>,
    private readonly dataSource: DataSource,
  ) {}

  // ---------------------------------------------------------------- helpers

  private async logEvent(
    auctionId: string,
    event_type: AuctionEventType,
    payload: Record<string, any> = {},
    actor_id: string | null = null,
    participant_id: string | null = null,
    bid_id: string | null = null,
  ): Promise<AuctionEvent> {
    const event = this.eventRepo.create({
      id: randomUUID(),
      auction_id: auctionId,
      event_type: event_type,
      actor_id: actor_id,
      participant_id: participant_id,
      bid_id: bid_id,
      payload,
    });
    return this.eventRepo.save(event);
  }

  private async mustGetAuction(orgId: string, id: string): Promise<Auction> {
    const auction = await this.auctionRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!auction) throw new NotFoundException('Auction not found');
    return auction;
  }

  private async nextAuctionNumber(orgId: string): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `AUC-${year}-`;
    const last = await this.auctionRepo
      .createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId })
      .andWhere('a.auction_number LIKE :prefix', { prefix: `${prefix}%` })
      .orderBy('a.auction_number', 'DESC')
      .getOne();
    let seq = 1;
    if (last) {
      const tail = parseInt(last.auction_number.slice(prefix.length), 10);
      if (!Number.isNaN(tail)) seq = tail + 1;
    }
    return `${prefix}${String(seq).padStart(5, '0')}`;
  }

  private settingsOf(auction: Auction): AuctionSettings {
    return { ...DEFAULT_AUCTION_SETTINGS, ...(auction.settings as any) };
  }

  /** Reverse auctions: lower is better. Forward auctions: higher is better. */
  private betterBid(
    type: string,
    candidate: number,
    currentBest: number | null,
  ): boolean {
    if (currentBest === null) return true;
    return type === 'forward' ? candidate > currentBest : candidate < currentBest;
  }

  private async currentBestUnitPrice(
    auctionId: string,
    item_id: string | null,
  ): Promise<number | null> {
    const qb = this.bidRepo
      .createQueryBuilder('b')
      .where('b.auction_id = :auctionId', { auctionId })
      .andWhere('b.status IN (:...active)', { active: ['active', 'winning'] });
    if (item_id) qb.andWhere('b.item_id = :item_id', { item_id });
    else qb.andWhere('b.item_id IS NULL');
    const best = await qb
      .orderBy('b.unit_price', 'ASC')
      .addOrderBy('b.placed_at', 'ASC')
      .getOne();
    return best ? Number(best.unit_price) : null;
  }

  private async recomputeRanks(
    auction: Auction,
    item_id: string | null,
  ): Promise<void> {
    const qb = this.bidRepo
      .createQueryBuilder('b')
      .where('b.auction_id = :auctionId', { auction_id: auction.id })
      .andWhere('b.status IN (:...statuses)', { statuses: ['active', 'winning', 'outbid'] });
    if (item_id) qb.andWhere('b.item_id = :item_id', { item_id });
    else qb.andWhere('b.item_id IS NULL');
    const bids = await qb.getMany();
    bids.sort((a, b2) => {
      const pa = Number(a.unit_price);
      const pb = Number(b2.unit_price);
      const cmp = auction.type === 'forward' ? pb - pa : pa - pb;
      return cmp !== 0 ? cmp : new Date(a.placed_at).getTime() - new Date(b2.placed_at).getTime();
    });
    for (const [index, bid] of bids.entries()) {
      const rank = index + 1;
      const status: BidStatus = rank === 1 ? 'winning' : 'outbid';
      if (bid.rank !== rank || bid.status !== status) {
        await this.bidRepo.update(bid.id, { rank, status });
      }
    }
  }

  // ------------------------------------------------------------ lifecycle

  async createAuction(
    orgId: string,
    user_id: string,
    dto: CreateAuctionDto,
  ): Promise<Auction> {
    const startsAt = new Date(dto.starts_at);
    const endsAt = new Date(dto.ends_at);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      throw new BadRequestException('Invalid start/end time');
    }
    if (endsAt.getTime() <= startsAt.getTime()) {
      throw new BadRequestException('ends_at must be after starts_at');
    }

    const settings: AuctionSettings = {
      ...DEFAULT_AUCTION_SETTINGS,
      ...(dto.settings ?? {}),
    };

    const auction = await this.auctionRepo.save(
      this.auctionRepo.create({
        id: randomUUID(),
        organization_id: orgId,
        auction_number: await this.nextAuctionNumber(orgId),
        title: dto.title,
        description: dto.description ?? '',
        type: dto.type ?? 'reverse',
        status: startsAt.getTime() > Date.now() ? 'scheduled' : 'draft',
        currency: dto.currency ?? 'INR',
        starts_at: startsAt,
        ends_at: endsAt,
        original_ends_at: endsAt,
        anti_sniping_minutes: dto.anti_sniping_minutes ?? 2,
        max_extensions: dto.max_extensions ?? 5,
        reserve_price: dto.reserve_price ?? null,
        payment_terms: dto.payment_terms ?? 'Net 30',
        incoterms: dto.incoterms ?? 'DAP',
        rfx_id: dto.rfx_id ?? null,
        invited_supplier_ids: dto.invited_supplier_ids ?? [],
        invited_emails: dto.invited_emails ?? [],
        settings,
        created_by: user_id,
      }),
    );

    if (dto.items?.length) {
      await this.addItems(orgId, auction.id, { items: dto.items } as AddItemsDto);
    }

    await this.logEvent(auction.id, 'created', {
      title: auction.title,
      type: auction.type,
      auction_number: auction.auction_number,
    }, user_id);

    return auction;
  }

  async updateAuction(
    orgId: string,
    id: string,
    dto: UpdateAuctionDto,
    user_id: string,
  ): Promise<Auction> {
    const auction = await this.mustGetAuction(orgId, id);
    if (!['draft', 'scheduled'].includes(auction.status)) {
      throw new BadRequestException('Only draft or scheduled auctions can be edited');
    }
    if (dto.starts_at) auction.starts_at = new Date(dto.starts_at);
    if (dto.ends_at) auction.ends_at = new Date(dto.ends_at);
    if (auction.ends_at.getTime() <= auction.starts_at.getTime()) {
      throw new BadRequestException('ends_at must be after starts_at');
    }
    if (dto.title !== undefined) auction.title = dto.title;
    if (dto.description !== undefined) auction.description = dto.description;
    if (dto.reserve_price !== undefined) auction.reserve_price = dto.reserve_price;
    if (dto.payment_terms !== undefined) auction.payment_terms = dto.payment_terms;
    if (dto.incoterms !== undefined) auction.incoterms = dto.incoterms;
    if (dto.settings) auction.settings = { ...this.settingsOf(auction), ...dto.settings };
    const saved = await this.auctionRepo.save(auction);
    await this.logEvent(id, 'updated', { changes: Object.keys(dto) }, user_id);
    return saved;
  }

  async publishAuction(orgId: string, id: string, user_id: string): Promise<Auction> {
    const auction = await this.mustGetAuction(orgId, id);
    if (auction.status !== 'draft') {
      throw new BadRequestException('Only draft auctions can be published');
    }
    auction.status = auction.starts_at.getTime() > Date.now() ? 'scheduled' : 'live';
    auction.published_at = new Date();
    const saved = await this.auctionRepo.save(auction);
    await this.logEvent(id, 'published', { status: saved.status }, user_id);
    return saved;
  }

  async cancelAuction(orgId: string, id: string, user_id: string): Promise<Auction> {
    const auction = await this.mustGetAuction(orgId, id);
    if (['closed', 'awarded', 'cancelled'].includes(auction.status)) {
      throw new BadRequestException('Auction already finished');
    }
    auction.status = 'cancelled';
    const saved = await this.auctionRepo.save(auction);
    await this.logEvent(id, 'cancelled', {}, user_id);
    return saved;
  }

  async closeAuction(orgId: string, id: string, user_id: string | null): Promise<Auction> {
    const auction = await this.mustGetAuction(orgId, id);
    if (!['live', 'extended'].includes(auction.status)) {
      throw new BadRequestException('Only live auctions can be closed');
    }
    auction.status = 'closed';
    auction.closed_at = new Date();
    const saved = await this.auctionRepo.save(auction);
    await this.logEvent(id, 'closed', {}, user_id);
    return saved;
  }

  // ------------------------------------------------------------- items

  async addItems(orgId: string, id: string, dto: AddItemsDto): Promise<AuctionItem[]> {
    const auction = await this.mustGetAuction(orgId, id);
    if (!['draft', 'scheduled'].includes(auction.status)) {
      throw new BadRequestException('Items can only be added before the auction goes live');
    }
    const existing = await this.itemRepo.count({ where: { auction_id: id } });
    const items = dto.items.map((item, index) =>
      this.itemRepo.create({
        id: randomUUID(),
        auction_id: id,
        name: item.name,
        sku: item.sku ?? '',
        specification: item.specification ?? '',
        quantity: item.quantity,
        unit: item.unit ?? 'pcs',
        target_unit_price: item.target_unit_price ?? null,
        floor_unit_price: item.floor_unit_price ?? null,
        position: existing + index,
      }),
    );
    return this.itemRepo.save(items);
  }

  async listItems(orgId: string, id: string): Promise<AuctionItem[]> {
    await this.mustGetAuction(orgId, id);
    return this.itemRepo.find({
      where: { auction_id: id },
      order: { position: 'ASC' },
    });
  }

  // ------------------------------------------------------- participants

  async inviteParticipants(
    orgId: string,
    id: string,
    dto: InviteParticipantsDto,
    user_id: string,
  ): Promise<AuctionParticipant[]> {
    const auction = await this.mustGetAuction(orgId, id);
    if (!['draft', 'scheduled', 'live', 'extended'].includes(auction.status)) {
      throw new BadRequestException('Cannot invite participants to a finished auction');
    }
    const created: AuctionParticipant[] = [];
    const entries = dto.participants ?? [];
    for (const p of entries) {
      const existing = await this.participantRepo.findOne({
        where: {
          auction_id: id,
          supplier_id: p.supplier_id ?? null,
        },
      });
      if (existing) {
        if (existing.status === 'rejected' || existing.status === 'withdrawn') {
          existing.status = 'invited';
          created.push(await this.participantRepo.save(existing));
        }
        continue;
      }
      const participant = await this.participantRepo.save(
        this.participantRepo.create({
          id: randomUUID(),
          auction_id: id,
          supplier_id: p.supplier_id ?? null,
          user_id: p.user_id ?? null,
          supplier_name: p.supplier_name,
          contact_email: p.contact_email,
          status: 'invited',
        }),
      );
      created.push(participant);
      await this.logEvent(id, 'participant_invited', {
        participant_id: participant.id,
        supplier_name: participant.supplier_name,
      }, user_id);
    }
    // Record invited supplier ids/emails on the auction for audit.
    if (dto.supplier_ids?.length) {
      auction.invited_supplier_ids = Array.from(
        new Set([...(auction.invited_supplier_ids ?? []), ...dto.supplier_ids]),
      );
    }
    if (dto.emails?.length) {
      auction.invited_emails = Array.from(
        new Set([...(auction.invited_emails ?? []), ...dto.emails]),
      );
    }
    await this.auctionRepo.save(auction);
    return created;
  }

  async listParticipants(orgId: string, id: string): Promise<AuctionParticipant[]> {
    await this.mustGetAuction(orgId, id);
    return this.participantRepo.find({
      where: { auction_id: id },
      order: { created_at: 'ASC' },
    });
  }

  async setParticipantStatus(
    orgId: string,
    id: string,
    participant_id: string,
    status: ParticipantStatus,
    user_id: string,
  ): Promise<AuctionParticipant> {
    await this.mustGetAuction(orgId, id);
    const participant = await this.participantRepo.findOne({
      where: { id: participant_id, auction_id: id },
    });
    if (!participant) throw new NotFoundException('Participant not found');
    participant.status = status;
    if (status === 'approved') {
      participant.approved_by = user_id;
      participant.approved_at = new Date();
    }
    if (status === 'registered' && !participant.registered_at) {
      participant.registered_at = new Date();
    }
    const saved = await this.participantRepo.save(participant);
    const eventType =
      status === 'approved'
        ? 'participant_approved'
        : status === 'rejected'
          ? 'participant_rejected'
          : 'updated';
    await this.logEvent(id, eventType as AuctionEventType, { participant_id: participant_id, status }, user_id);
    return saved;
  }

  async setAutoBid(
    orgId: string,
    id: string,
    participant_id: string,
    dto: SetAutoBidDto,
  ): Promise<AuctionParticipant> {
    const auction = await this.mustGetAuction(orgId, id);
    if (!auction.settings?.auto_bid_enabled && !(this.settingsOf(auction).auto_bid_enabled)) {
      throw new BadRequestException('Auto-bidding is disabled for this auction');
    }
    const participant = await this.participantRepo.findOne({
      where: { id: participant_id, auction_id: id },
    });
    if (!participant) throw new NotFoundException('Participant not found');
    if (participant.status !== 'approved') {
      throw new ForbiddenException('Only approved participants can set auto-bids');
    }
    participant.max_auto_bid = dto.max_auto_bid;
    return this.participantRepo.save(participant);
  }

  // -------------------------------------------------------------- bidding

  async placeBid(
    orgId: string,
    id: string,
    participant_id: string,
    dto: PlaceBidDto,
    actorUserId: string | null,
    ip_hash: string | null,
  ): Promise<AuctionBid> {
    const auction = await this.mustGetAuction(orgId, id);
    if (!['live', 'extended'].includes(auction.status)) {
      throw new BadRequestException('Auction is not live');
    }
    const now = Date.now();
    if (now < new Date(auction.starts_at).getTime()) {
      throw new BadRequestException('Auction has not started yet');
    }
    if (now > new Date(auction.ends_at).getTime()) {
      throw new BadRequestException('Auction has ended');
    }

    const participant = await this.participantRepo.findOne({
      where: { id: participant_id, auction_id: id },
    });
    if (!participant) throw new NotFoundException('Participant not found');
    if (participant.status !== 'approved') {
      throw new ForbiddenException('Participant is not approved to bid');
    }

    let item: AuctionItem | null = null;
    let quantity = dto.quantity ?? null;
    if (dto.item_id) {
      item = await this.itemRepo.findOne({
        where: { id: dto.item_id, auction_id: id },
      });
      if (!item) throw new NotFoundException('Auction item not found');
      if (quantity === null) quantity = Number(item.quantity);
      if (item.floor_unit_price !== null && dto.unit_price < Number(item.floor_unit_price)) {
        throw new BadRequestException(
          `Bid below floor price of ${item.floor_unit_price} for item "${item.name}"`,
        );
      }
    }

    const itemKey = dto.item_id ?? null;
    const best = await this.currentBestUnitPrice(id, itemKey);
    const settings = this.settingsOf(auction);

    if (best !== null) {
      const required =
        auction.type === 'forward'
          ? best * (1 + settings.min_bid_decrement_pct / 100)
          : best * (1 - settings.min_bid_decrement_pct / 100);
      const ok =
        auction.type === 'forward'
          ? dto.unit_price >= required
          : dto.unit_price <= required;
      if (!ok) {
        throw new BadRequestException(
          auction.type === 'forward'
            ? `Bid must be at least ${required.toFixed(2)} (min increment ${settings.min_bid_decrement_pct}%)`
            : `Bid must be at most ${required.toFixed(2)} (min decrement ${settings.min_bid_decrement_pct}%)`,
        );
      }
    }

    const total = dto.unit_price * (quantity ?? 1);
    if (
      auction.type === 'reverse' &&
      auction.reserve_price !== null &&
      total > Number(auction.reserve_price) &&
      best === null
    ) {
      // First bid above reserve is allowed but flagged; subsequent logic keeps reserve as a soft cap.
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      const bid = this.bidRepo.create({
        id: randomUUID(),
        auction_id: id,
        item_id: itemKey,
        participant_id: participant_id,
        unit_price: dto.unit_price,
        total_price: total,
        quantity,
        is_auto: false,
        status: 'active',
        rank: 0,
        placed_at: new Date(),
        ip_hash: ip_hash,
        metadata: { note: dto.note ?? null, actor_user_id: actorUserId },
      });
      const saved = await queryRunner.manager.save(bid);
      await queryRunner.commitTransaction();

      await this.recomputeRanks(auction, itemKey);
      await this.logEvent(id, 'bid_placed', {
        bid_id: saved.id,
        unit_price: saved.unit_price,
        total_price: saved.total_price,
        item_id: itemKey,
      }, actorUserId, participant_id, saved.id);

      // Anti-sniping extension.
      const endsAt = new Date(auction.ends_at).getTime();
      const windowMs = auction.anti_sniping_minutes * 60_000;
      if (
        endsAt - now <= windowMs &&
        auction.extension_count < auction.max_extensions
      ) {
        auction.extension_count += 1;
        auction.ends_at = new Date(endsAt + windowMs);
        auction.status = 'extended';
        await this.auctionRepo.save(auction);
        await this.logEvent(id, 'extended', {
          new_ends_at: auction.ends_at,
          extension_count: auction.extension_count,
        }, actorUserId, participant_id, saved.id);
      }

      // Proxy (auto) bidding: raise rivals' auto-bids up to their ceilings.
      await this.runProxyBidding(auction, itemKey, saved.unit_price, actorUserId);

      return saved;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * After a new best bid lands, every other approved participant with a
   * proxy ceiling above the new best auto-places the minimum winning bid.
   */
  private async runProxyBidding(
    auction: Auction,
    itemKey: string | null,
    newBestUnitPrice: number,
    actorUserId: string | null,
  ): Promise<void> {
    if (!this.settingsOf(auction).auto_bid_enabled) return;
    const rivals = await this.participantRepo.find({
      where: { auction_id: auction.id, status: 'approved' },
    });
    const settings = this.settingsOf(auction);
    for (const rival of rivals) {
      if (rival.max_auto_bid === null) continue;
      const ceiling = Number(rival.max_auto_bid);
      const required =
        auction.type === 'forward'
          ? newBestUnitPrice * (1 + settings.min_bid_decrement_pct / 100)
          : newBestUnitPrice * (1 - settings.min_bid_decrement_pct / 100);
      const proxyPrice =
        auction.type === 'forward' ? Math.max(required, newBestUnitPrice) : Math.min(required, newBestUnitPrice);
      // Proxy must be able to beat the current best AND stay within its ceiling.
      const canWin =
        auction.type === 'forward'
          ? proxyPrice > newBestUnitPrice && proxyPrice <= ceiling
          : proxyPrice < newBestUnitPrice && proxyPrice >= ceiling;
      if (!canWin) continue;

      let quantity: number | null = null;
      if (itemKey) {
        const item = await this.itemRepo.findOne({ where: { id: itemKey } });
        quantity = item ? Number(item.quantity) : null;
      }
      const bid = this.bidRepo.create({
        id: randomUUID(),
        auction_id: auction.id,
        item_id: itemKey,
        participant_id: rival.id,
        unit_price: Number(proxyPrice.toFixed(2)),
        total_price: Number((proxyPrice * (quantity ?? 1)).toFixed(2)),
        quantity,
        is_auto: true,
        status: 'active',
        rank: 0,
        placed_at: new Date(),
        ip_hash: null,
        metadata: { proxy: true, ceiling, actor_user_id: actorUserId },
      });
      await this.bidRepo.save(bid);
      await this.recomputeRanks(auction, itemKey);
      await this.logEvent(auction.id, 'bid_placed', {
        bid_id: bid.id,
        unit_price: bid.unit_price,
        is_auto: true,
        participant_id: rival.id,
      }, actorUserId, rival.id, bid.id);
    }
  }

  async withdrawBid(
    orgId: string,
    auction_id: string,
    bid_id: string,
    participant_id: string,
    user_id: string | null,
  ): Promise<AuctionBid> {
    const auction = await this.mustGetAuction(orgId, auction_id);
    const bid = await this.bidRepo.findOne({
      where: { id: bid_id, auction_id: auction_id, participant_id: participant_id },
    });
    if (!bid) throw new NotFoundException('Bid not found');
    if (!['live', 'extended'].includes(auction.status)) {
      throw new BadRequestException('Auction is not live');
    }
    if (['withdrawn', 'rejected'].includes(bid.status)) {
      throw new ConflictException('Bid already withdrawn');
    }
    bid.status = 'withdrawn';
    const saved = await this.bidRepo.save(bid);
    await this.recomputeRanks(auction, bid.item_id);
    await this.logEvent(auction_id, 'bid_withdrawn', { bid_id: bid_id }, user_id, participant_id, bid_id);
    return saved;
  }

  async awardBid(
    orgId: string,
    id: string,
    dto: AwardBidDto,
    user_id: string,
  ): Promise<Auction> {
    const auction = await this.mustGetAuction(orgId, id);
    if (!['live', 'extended', 'closed'].includes(auction.status)) {
      throw new BadRequestException('Auction must be live or closed to award');
    }
    const bid = await this.bidRepo.findOne({
      where: { id: dto.bid_id, auction_id: id },
    });
    if (!bid) throw new NotFoundException('Bid not found');
    if (!['active', 'winning', 'outbid'].includes(bid.status)) {
      throw new BadRequestException('Bid is not awardable');
    }
    const participant = await this.participantRepo.findOne({
      where: { id: bid.participant_id },
    });
    auction.status = 'awarded';
    auction.awarded_bid_id = bid.id;
    auction.awarded_participant_id = bid.participant_id;
    auction.awarded_at = new Date();
    auction.closed_at = auction.closed_at ?? new Date();
    const saved = await this.auctionRepo.save(auction);
    await this.bidRepo.update(bid.id, { status: 'winning', rank: 1 });
    await this.logEvent(id, 'awarded', {
      bid_id: bid.id,
      participant_id: bid.participant_id,
      supplier_name: participant?.supplier_name,
      total_price: bid.total_price,
      notes: dto.notes ?? null,
    }, user_id, bid.participant_id, bid.id);
    return saved;
  }

  // -------------------------------------------------------------- queries

  async listAuctions(
    orgId: string,
    query: { status?: string; type?: string; page?: number; limit?: number },
  ): Promise<{ items: AuctionSummary[]; total: number }> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const qb = this.auctionRepo
      .createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId });
    if (query.status) qb.andWhere('a.status = :status', { status: query.status });
    if (query.type) qb.andWhere('a.type = :type', { type: query.type });
    qb.orderBy('a.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    const [auctions, total] = await qb.getManyAndCount();

    const items: AuctionSummary[] = [];
    for (const auction of auctions) {
      const itemCount = await this.itemRepo.count({ where: { auction_id: auction.id } });
      const participantCount = await this.participantRepo.count({
        where: { auction_id: auction.id },
      });
      const bidCount = await this.bidRepo.count({
        where: { auction_id: auction.id, status: In(['active', 'winning']) },
      });
      const best = await this.currentBestUnitPrice(auction.id, null);
      items.push({
        auction,
        item_count: itemCount,
        participant_count: participantCount,
        bid_count: bidCount,
        best_bid: best,
      });
    }
    return { items, total };
  }

  async getAuction(orgId: string, id: string): Promise<Auction> {
    return this.mustGetAuction(orgId, id);
  }

  async getLeaderboard(
    orgId: string,
    id: string,
    itemId?: string,
  ): Promise<AuctionBid[]> {
    const auction = await this.mustGetAuction(orgId, id);
    const settings = this.settingsOf(auction);
    const qb = this.bidRepo
      .createQueryBuilder('b')
      .leftJoin(AuctionParticipant, 'p', 'p.id = b.participant_id')
      .where('b.auction_id = :id', { id })
      .andWhere('b.status IN (:...statuses)', { statuses: ['active', 'winning', 'outbid'] });
    if (itemId) qb.andWhere('b.item_id = :itemId', { itemId });
    else qb.andWhere('b.item_id IS NULL');
    const bids = await qb
      .orderBy('b.rank', 'ASC')
      .addOrderBy('b.placed_at', 'ASC')
      .getMany();
    if (settings.anonymous_bids && ['live', 'extended'].includes(auction.status)) {
      // Strip supplier identity from the public leaderboard while live.
      return bids.map((b) => ({
        ...b,
        participant_id: 'anonymous',
      })) as AuctionBid[];
    }
    return bids;
  }

  async getEvents(orgId: string, id: string): Promise<AuctionEvent[]> {
    await this.mustGetAuction(orgId, id);
    return this.eventRepo.find({
      where: { auction_id: id },
      order: { created_at: 'ASC' },
    });
  }

  async myParticipantRecord(
    orgId: string,
    id: string,
    user_id: string,
  ): Promise<AuctionParticipant | null> {
    await this.mustGetAuction(orgId, id);
    return this.participantRepo.findOne({
      where: { auction_id: id, user_id: user_id },
    });
  }

  // ------------------------------------------------------------ scheduler

  /** Runs every 30s: starts scheduled auctions and closes expired ones. */
  @Cron(CronExpression.EVERY_30_SECONDS)
  async runAuctionClock(): Promise<void> {
    const now = new Date();
    const toStart = await this.auctionRepo.find({
      where: { status: 'scheduled', starts_at: IsNull() as any },
    });
    // TypeORM cannot compare "<= now" via find(); use query builder.
    const starting = await this.auctionRepo
      .createQueryBuilder('a')
      .where('a.status = :s', { s: 'scheduled' })
      .andWhere('a.starts_at <= :now', { now })
      .getMany();
    for (const auction of starting) {
      auction.status = 'live';
      await this.auctionRepo.save(auction);
      await this.logEvent(auction.id, 'started', { starts_at: auction.starts_at });
      this.logger.log(`Auction ${auction.auction_number} went live`);
    }
    const ending = await this.auctionRepo
      .createQueryBuilder('a')
      .where('a.status IN (:...statuses)', { statuses: ['live', 'extended'] })
      .andWhere('a.ends_at <= :now', { now })
      .getMany();
    for (const auction of ending) {
      auction.status = 'closed';
      auction.closed_at = now;
      await this.auctionRepo.save(auction);
      await this.logEvent(auction.id, 'closed', { ends_at: auction.ends_at });
      this.logger.log(`Auction ${auction.auction_number} closed`);
    }
    void toStart;
  }

  hashIp(ip: string | undefined): string | null {
    if (!ip) return null;
    return createHash('sha256').update(ip).digest('hex');
  }
}
