import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Between } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';

import {
  Auction,
  AuctionType,
  AuctionStatus,
  BidStatus,
  AuctionBid,
  GroupBuy,
  GroupBuyStatus,
  GroupBuyParticipant,
  DynamicPricingRule,
  DynamicPricingRuleType,
  PriceQuote,
  MarketplacePromotion,
} from './entities';

import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';
import { AiIntelligenceService } from '../ai-intelligence/ai-intelligence.service';

@Injectable()
export class MarketplaceAdvancedService {
  private readonly logger = new Logger(MarketplaceAdvancedService.name);

  constructor(
    @InjectRepository(Auction)
    private readonly auctionRepo: Repository<Auction>,
    @InjectRepository(AuctionBid)
    private readonly bidRepo: Repository<AuctionBid>,
    @InjectRepository(GroupBuy)
    private readonly groupBuyRepo: Repository<GroupBuy>,
    @InjectRepository(GroupBuyParticipant)
    private readonly participantRepo: Repository<GroupBuyParticipant>,
    @InjectRepository(DynamicPricingRule)
    private readonly pricingRuleRepo: Repository<DynamicPricingRule>,
    @InjectRepository(PriceQuote)
    private readonly quoteRepo: Repository<PriceQuote>,
    @InjectRepository(MarketplacePromotion)
    private readonly promotionRepo: Repository<MarketplacePromotion>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly aiService: AiIntelligenceService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== AUCTION MANAGEMENT ====================

  async createAuction(
    organizationId: string,
    userId: string,
    data: {
      productId: string;
      supplierId?: string;
      type: AuctionType;
      title: string;
      description?: string;
      startingPrice: number;
      reservePrice?: number;
      buyNowPrice?: number;
      minIncrement?: number;
      quantity?: number;
      lotSize?: number;
      startTime: Date;
      endTime: Date;
      extensionMinutes?: number;
      maxExtensions?: number;
      bidderRequirements?: Record<string, any>;
      termsAndConditions?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<Auction> {
    await this.validateOrgAccess(userId, organizationId);

    const product = await this.productRepo.findOne({
      where: { id: data.productId, organization_id: organizationId },
    });
    if (!product) throw new NotFoundException('Product not found');

    if (data.supplierId) {
      const supplier = await this.supplierRepo.findOne({
        where: { id: data.supplierId, organization_id: organizationId },
      });
      if (!supplier) throw new NotFoundException('Supplier not found');
    }

    if (data.startTime >= data.endTime) {
      throw new BadRequestException('Start time must be before end time');
    }

    if (data.reservePrice && data.reservePrice > data.startingPrice) {
      throw new BadRequestException('Reserve price cannot exceed starting price');
    }

    if (data.buyNowPrice && data.buyNowPrice <= data.startingPrice) {
      throw new BadRequestException('Buy now price must exceed starting price');
    }

    const auction = this.auctionRepo.create({
      organization_id: organizationId,
      product_id: data.productId,
      supplier_id: data.supplierId,
      type: data.type,
      title: data.title,
      description: data.description,
      starting_price: data.startingPrice,
      reserve_price: data.reservePrice,
      buy_now_price: data.buyNowPrice,
      min_increment: data.minIncrement || this.calculateMinIncrement(data.startingPrice),
      current_price: data.startingPrice,
      quantity: data.quantity || 1,
      lot_size: data.lotSize || 1,
      start_time: data.startTime,
      end_time: data.endTime,
      extension_minutes: data.extensionMinutes || 5,
      max_extensions: data.maxExtensions || 3,
      bidder_requirements: data.bidderRequirements,
      terms_and_conditions: data.termsAndConditions,
      metadata: data.metadata,
      created_by: userId,
      status: AuctionStatus.DRAFT,
    });

    const saved = await this.auctionRepo.save(auction);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'auction_created',
      resource_type: 'auction',
      resource_id: saved.id,
      metadata: { type: data.type, product_id: data.productId },
    });

    return saved;
  }

  async getAuctions(
    organizationId: string,
    filters?: {
      status?: AuctionStatus;
      productId?: string;
      supplierId?: string;
      type?: AuctionType;
      fromDate?: Date;
      toDate?: Date;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: Auction[]; total: number }> {
    const qb = this.auctionRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.product', 'p')
      .leftJoinAndSelect('a.supplier', 's')
      .leftJoinAndSelect('a.creator', 'c')
      .where('a.organization_id = :orgId', { org_id: organizationId });

    if (filters?.status) qb.andWhere('a.status = :status', { status: filters.status });
    if (filters?.productId) qb.andWhere('a.product_id = :productId', { productId: filters.productId });
    if (filters?.supplierId) qb.andWhere('a.supplier_id = :supplierId', { supplierId: filters.supplierId });
    if (filters?.type) qb.andWhere('a.type = :type', { type: filters.type });
    if (filters?.fromDate) qb.andWhere('a.created_at >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('a.created_at <= :toDate', { toDate: filters.toDate });

    const total = await qb.getCount();

    qb.orderBy('a.created_at', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();

    return { data, total };
  }

  async getAuctionById(organizationId: string, auctionId: string): Promise<Auction> {
    const auction = await this.auctionRepo.findOne({
      where: { id: auctionId, organization_id: organizationId },
      relations: ['product', 'supplier', 'creator', 'winner', 'bids', 'bids.bidder'],
    });

    if (!auction) {
      throw new NotFoundException('Auction not found');
    }

    return auction;
  }

  async publishAuction(organizationId: string, auctionId: string, userId: string): Promise<Auction> {
    const auction = await this.getAuctionById(organizationId, auctionId);

    if (auction.status !== AuctionStatus.DRAFT && auction.status !== AuctionStatus.SCHEDULED) {
      throw new BadRequestException('Only draft or scheduled auctions can be published');
    }

    if (auction.start_time < new Date()) {
      auction.status = AuctionStatus.LIVE;
    } else {
      auction.status = AuctionStatus.SCHEDULED;
    }

    auction.published_at = new Date();
    const saved = await this.auctionRepo.save(auction);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'auction_published',
      resource_type: 'auction',
      resource_id: auctionId,
    });

    // Notify potential bidders
    this.notifyPotentialBidders(saved).catch(() => {});

    return saved;
  }

  async placeBid(
    organizationId: string,
    auctionId: string,
    userId: string,
    data: {
      amount: number;
      quantity?: number;
      isProxy?: boolean;
      proxyMaxAmount?: number;
    },
  ): Promise<AuctionBid> {
    const auction = await this.auctionRepo.findOne({
      where: { id: auctionId, organization_id: organizationId },
    });

    if (!auction) {
      throw new NotFoundException('Auction not found');
    }

    if (auction.status !== AuctionStatus.LIVE) {
      throw new BadRequestException('Auction is not live');
    }

    if (auction.end_time < new Date()) {
      throw new BadRequestException('Auction has ended');
    }

    // Validate bid amount
    const minBid = auction.current_price + (auction.min_increment || 1);
    if (data.amount < minBid) {
      throw new BadRequestException(`Bid must be at least ${minBid}`);
    }

    if (auction.buy_now_price && data.amount >= auction.buy_now_price) {
      // Buy now - end auction immediately
      return this.executeBuyNow(organizationId, auctionId, userId, data);
    }

    // Check proxy bid
    if (data.isProxy && data.proxyMaxAmount) {
      if (data.proxyMaxAmount < data.amount) {
        throw new BadRequestException('Proxy max amount must be >= bid amount');
      }
    }

    // Check if user is already highest bidder
    const existingHighBid = await this.bidRepo.findOne({
      where: { auction_id: auctionId, bidder_id: userId, status: BidStatus.ACTIVE },
      order: { amount: 'DESC' },
    });

    if (existingHighBid && existingHighBid.amount >= data.amount) {
      throw new BadRequestException('You are already the highest bidder');
    }

    // Update previous bids to outbid
    await this.bidRepo.update(
      { auction_id: auctionId, status: BidStatus.ACTIVE },
      { status: BidStatus.OUTBID },
    );

    // Create new bid
    const bid = this.bidRepo.create({
      auction_id: auctionId,
      bidder_id: userId,
      amount: data.amount,
      quantity: data.quantity || 1,
      status: BidStatus.ACTIVE,
      is_proxy: data.isProxy || false,
      proxy_max_amount: data.proxyMaxAmount,
    });

    const saved = await this.bidRepo.save(bid);

    // Update auction current price
    auction.current_price = data.amount;
    await this.auctionRepo.save(auction);

    // Handle proxy bidding
    if (data.isProxy && data.proxyMaxAmount) {
      this.processProxyBids(auctionId, userId, data.proxyMaxAmount).catch(() => {});
    }

    // Notify outbid users
    this.notifyOutbidUsers(auctionId, userId, data.amount).catch(() => {});

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'auction_bid_placed',
      resource_type: 'auction_bid',
      resource_id: saved.id,
      metadata: { auction_id: auctionId, amount: data.amount },
    });

    this.eventEmitter.emit('auction.bid.placed', { bid: saved, auction, organizationId });

    return saved;
  }

  private async executeBuyNow(
    organizationId: string,
    auctionId: string,
    userId: string,
    data: { amount: number; quantity?: number },
  ): Promise<AuctionBid> {
    const auction = await this.auctionRepo.findOne({ where: { id: auctionId } });
    if (!auction) throw new NotFoundException('Auction not found');

    // Mark all other bids as lost
    await this.bidRepo.update(
      { auction_id: auctionId, status: In([BidStatus.ACTIVE, BidStatus.OUTBID]) },
      { status: BidStatus.LOST },
    );

    // Create winning bid
    const bid = this.bidRepo.create({
      auction_id: auctionId,
      bidder_id: userId,
      amount: auction.buy_now_price!,
      quantity: data.quantity || 1,
      status: BidStatus.WON,
    });

    const saved = await this.bidRepo.save(bid);

    // End auction
    auction.status = AuctionStatus.ENDED;
    auction.ended_at = new Date();
    auction.winner_id = userId;
    auction.winning_price = auction.buy_now_price!;
    await this.auctionRepo.save(auction);

    await this.settleAuction(organizationId, auctionId);

    return saved;
  }

  private async processProxyBids(auctionId: string, excludeUserId: string, maxAmount: number): Promise<void> {
    const proxyBids = await this.bidRepo.find({
      where: { auction_id: auctionId, is_proxy: true, status: BidStatus.ACTIVE },
      order: { proxy_max_amount: 'DESC' },
    });

    for (const proxyBid of proxyBids) {
      if (proxyBid.bidder_id === excludeUserId) continue;
      if (!proxyBid.proxy_max_amount || proxyBid.proxy_max_amount <= maxAmount) continue;

      const currentHighBid = await this.bidRepo.findOne({
        where: { auction_id: auctionId, status: BidStatus.ACTIVE },
        order: { amount: 'DESC' },
      });

      if (!currentHighBid) continue;

      const nextBidAmount = Math.min(
        currentHighBid.amount + 1,
        proxyBid.proxy_max_amount,
      );

      if (nextBidAmount <= currentHighBid.amount) continue;

      // Place proxy bid
      await this.bidRepo.update(
        { auction_id: auctionId, status: BidStatus.ACTIVE },
        { status: BidStatus.OUTBID },
      );

      const newBid = this.bidRepo.create({
        auction_id: auctionId,
        bidder_id: proxyBid.bidder_id,
        amount: nextBidAmount,
        quantity: 1,
        status: BidStatus.ACTIVE,
        is_proxy: true,
        proxy_max_amount: proxyBid.proxy_max_amount,
      });

      await this.bidRepo.save(newBid);

      const auction = await this.auctionRepo.findOne({ where: { id: auctionId } });
      if (auction) {
        auction.current_price = nextBidAmount;
        await this.auctionRepo.save(auction);
      }

      // Small delay to simulate realistic bidding
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  private async notifyPotentialBidders(auction: Auction): Promise<void> {
    // Find users who have shown interest in similar products
    // This is a simplified version - in production, use recommendation engine
    this.notificationsService.sendNotification({
      organization_id: auction.organization_id,
      type: 'auction_started',
      title: `New Auction: ${auction.title}`,
      message: `Auction for ${auction.product?.name} started at ${auction.starting_price}`,
      resource_type: 'auction',
      resource_id: auction.id,
    }).catch(() => {});
  }

  private async notifyOutbidUsers(auctionId: string, newBidderId: string, newAmount: number): Promise<void> {
    const outbidBids = await this.bidRepo.find({
      where: { auction_id: auctionId, status: BidStatus.OUTBID },
      relations: ['bidder'],
    });

    for (const bid of outbidBids) {
      if (bid.bidder_id !== newBidderId) {
        this.notificationsService.sendNotification({
          organization_id: bid.auction.organization_id,
          type: 'auction_outbid',
          title: 'You have been outbid',
          message: `Your bid on auction ${auctionId} was outbid. Current price: ${newAmount}`,
          resource_type: 'auction',
          resource_id: auctionId,
        }).catch(() => {});
      }
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async checkAuctionEndings(): Promise<void> {
    const now = new Date();

    // End auctions that have passed their end time
    const endingAuctions = await this.auctionRepo.find({
      where: {
        status: In([AuctionStatus.LIVE, AuctionStatus.SCHEDULED]),
        end_time: LessThan(now),
      },
    });

    for (const auction of endingAuctions) {
      await this.endAuction(auction.organization_id, auction.id);
    }

    // Check for scheduled auctions that should start
    const startingAuctions = await this.auctionRepo.find({
      where: {
        status: AuctionStatus.SCHEDULED,
        start_time: LessThan(now),
      },
    });

    for (const auction of startingAuctions) {
      auction.status = AuctionStatus.LIVE;
      await this.auctionRepo.save(auction);
      this.eventEmitter.emit('auction.started', { auction, organization_id: auction.organization_id });
    }
  }

  private async endAuction(organizationId: string, auctionId: string): Promise<void> {
    const auction = await this.auctionRepo.findOne({ where: { id: auctionId } });
    if (!auction || auction.status === AuctionStatus.ENDED) return;

    const winningBid = await this.bidRepo.findOne({
      where: { auction_id: auctionId, status: BidStatus.ACTIVE },
      order: { amount: 'DESC' },
    });

    if (winningBid) {
      // Check reserve price
      if (auction.reserve_price && winningBid.amount < auction.reserve_price) {
        auction.status = AuctionStatus.ENDED;
        auction.ended_at = new Date();
        await this.auctionRepo.save(auction);

        this.notificationsService.sendNotification({
          organization_id: organizationId,
          type: 'auction_reserve_not_met',
          title: 'Auction ended - Reserve not met',
          message: `Your bid of ${winningBid.amount} did not meet the reserve price`,
          resource_type: 'auction',
          resource_id: auctionId,
        }).catch(() => {});

        return;
      }

      winningBid.status = BidStatus.WON;
      await this.bidRepo.save(winningBid);

      auction.status = AuctionStatus.ENDED;
      auction.ended_at = new Date();
      auction.winner_id = winningBid.bidder_id;
      auction.winning_price = winningBid.amount;
      await this.auctionRepo.save(auction);

      await this.settleAuction(organizationId, auctionId);
    } else {
      auction.status = AuctionStatus.ENDED;
      auction.ended_at = new Date();
      await this.auctionRepo.save(auction);
    }

    // Mark remaining active bids as lost
    await this.bidRepo.update(
      { auction_id: auctionId, status: BidStatus.ACTIVE },
      { status: BidStatus.LOST },
    );
  }

  private async settleAuction(organizationId: string, auctionId: string): Promise<void> {
    const auction = await this.auctionRepo.findOne({ where: { id: auctionId }, relations: ['product', 'winner'] });
    if (!auction || !auction.winner_id) return;

    auction.status = AuctionStatus.SETTLED;
    await this.auctionRepo.save(auction);

    // Create purchase order for winner
    // This would integrate with procurement module

    this.notificationsService.sendNotification({
      organization_id: organizationId,
      type: 'auction_won',
      title: 'Congratulations! You won the auction',
      message: `You won the auction for ${auction.product?.name} at ${auction.winning_price}`,
      resource_type: 'auction',
      resource_id: auctionId,
    }).catch(() => {});

    this.eventEmitter.emit('auction.settled', { auction, organizationId });
  }

  // ==================== GROUP BUY MANAGEMENT ====================

  async createGroupBuy(
    organizationId: string,
    userId: string,
    data: {
      productId: string;
      supplierId?: string;
      title: string;
      description?: string;
      targetPrice: number;
      listPrice: number;
      minQuantity: number;
      maxQuantity?: number;
      tieredPricing?: Array<{ min_qty: number; price: number }>;
      participantRewards?: Record<string, any>;
      startTime: Date;
      endTime: Date;
      metadata?: Record<string, any>;
    },
  ): Promise<GroupBuy> {
    await this.validateOrgAccess(userId, organizationId);

    const product = await this.productRepo.findOne({
      where: { id: data.productId, organization_id: organizationId },
    });
    if (!product) throw new NotFoundException('Product not found');

    const groupBuy = this.groupBuyRepo.create({
      organization_id: organizationId,
      product_id: data.productId,
      supplier_id: data.supplierId,
      title: data.title,
      description: data.description,
      target_price: data.targetPrice,
      list_price: data.listPrice,
      min_quantity: data.minQuantity,
      max_quantity: data.maxQuantity,
      tiered_pricing: data.tieredPricing,
      participant_rewards: data.participantRewards,
      start_time: data.startTime,
      end_time: data.endTime,
      metadata: data.metadata,
      created_by: userId,
      status: GroupBuyStatus.FORMING,
    });

    const saved = await this.groupBuyRepo.save(groupBuy);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'group_buy_created',
      resource_type: 'group_buy',
      resource_id: saved.id,
      metadata: { product_id: data.productId, target_price: data.targetPrice },
    });

    return saved;
  }

  async joinGroupBuy(
    organizationId: string,
    groupBuyId: string,
    userId: string,
    data: { quantity: number },
  ): Promise<GroupBuyParticipant> {
    const groupBuy = await this.groupBuyRepo.findOne({ where: { id: groupBuyId, organization_id: organizationId } });
    if (!groupBuy) throw new NotFoundException('Group buy not found');

    if (groupBuy.status !== GroupBuyStatus.FORMING && groupBuy.status !== GroupBuyStatus.ACTIVE) {
      throw new BadRequestException('Group buy is not accepting participants');
    }

    if (groupBuy.end_time < new Date()) {
      throw new BadRequestException('Group buy has ended');
    }

    if (groupBuy.max_quantity && groupBuy.current_quantity + data.quantity > groupBuy.max_quantity) {
      throw new BadRequestException('Exceeds maximum quantity');
    }

    // Check if user already participating
    const existing = await this.participantRepo.findOne({
      where: { group_buy_id: groupBuyId, user_id: userId },
    });
    if (existing) throw new BadRequestException('Already participating');

    const participant = this.participantRepo.create({
      group_buy_id: groupBuyId,
      user_id: userId,
      quantity: data.quantity,
      committed_price: groupBuy.target_price,
      status: 'committed',
    });

    const saved = await this.participantRepo.save(participant);

    // Update group buy totals
    groupBuy.current_quantity += data.quantity;
    groupBuy.participant_count += 1;
    if (groupBuy.current_quantity >= groupBuy.min_quantity) {
      groupBuy.status = GroupBuyStatus.ACTIVE;
    }
    await this.groupBuyRepo.save(groupBuy);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'group_buy_joined',
      resource_type: 'group_buy_participant',
      resource_id: saved.id,
      metadata: { group_buy_id: groupBuyId, quantity: data.quantity },
    });

    return saved;
  }

  async getGroupBuys(
    organizationId: string,
    filters?: { status?: GroupBuyStatus; productId?: string; limit?: number; offset?: number },
  ): Promise<{ data: GroupBuy[]; total: number }> {
    const qb = this.groupBuyRepo
      .createQueryBuilder('gb')
      .leftJoinAndSelect('gb.product', 'p')
      .leftJoinAndSelect('gb.supplier', 's')
      .where('gb.organization_id = :orgId', { org_id: organizationId });

    if (filters?.status) qb.andWhere('gb.status = :status', { status: filters.status });
    if (filters?.productId) qb.andWhere('gb.product_id = :productId', { productId: filters.productId });

    const total = await qb.getCount();
    qb.orderBy('gb.created_at', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  @Cron('0 */15 * * * *')
  async checkGroupBuyEndings(): Promise<void> {
    const now = new Date();

    const endingGroupBuys = await this.groupBuyRepo.find({
      where: {
        status: In([GroupBuyStatus.FORMING, GroupBuyStatus.ACTIVE]),
        end_time: LessThan(now),
      },
    });

    for (const gb of endingGroupBuys) {
      if (gb.current_quantity >= gb.min_quantity) {
        gb.status = GroupBuyStatus.SUCCESS;
        await this.settleGroupBuy(gb.organization_id, gb.id);
      } else {
        gb.status = GroupBuyStatus.FAILED;
        await this.groupBuyRepo.save(gb);

        // Notify participants
        const participants = await this.participantRepo.find({ where: { group_buy_id: gb.id } });
        for (const p of participants) {
          this.notificationsService.sendNotification({
            organization_id: gb.organization_id,
            type: 'group_buy_failed',
            title: 'Group buy did not reach minimum quantity',
            message: `Group buy for ${gb.product?.name} failed to reach minimum quantity`,
            resource_type: 'group_buy',
            resource_id: gb.id,
          }).catch(() => {});
        }
      }
    }
  }

  private async settleGroupBuy(organizationId: string, groupBuyId: string): Promise<void> {
    const gb = await this.groupBuyRepo.findOne({ where: { id: groupBuyId }, relations: ['product', 'participants'] });
    if (!gb) return;

    // Determine final price based on tiered pricing
    let finalPrice = gb.target_price;
    if (gb.tiered_pricing) {
      for (const tier of gb.tiered_pricing.sort((a, b) => b.min_qty - a.min_qty)) {
        if (gb.current_quantity >= tier.min_qty) {
          finalPrice = tier.price;
          break;
        }
      }
    }

    // Update all participants with final price
    await this.participantRepo.update(
      { group_buy_id: groupBuyId, status: 'committed' },
      { committed_price: finalPrice, status: 'confirmed' },
    );

    gb.status = GroupBuyStatus.SETTLED;
    gb.settled_at = new Date();
    await this.groupBuyRepo.save(gb);

    // Create purchase orders for confirmed participants
    // This would integrate with procurement module

    this.eventEmitter.emit('group_buy.settled', { groupBuy: gb, organizationId });
  }

  // ==================== DYNAMIC PRICING ====================

  async listPricingRules(
    organizationId: string,
    filters: { type?: string; status?: string; search?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: DynamicPricingRule[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(filters.limit) || 20));
    const query = this.pricingRuleRepo
      .createQueryBuilder('rule')
      .where('rule.organization_id = :organizationId', { organizationId });

    if (filters.type) query.andWhere('rule.type = :type', { type: filters.type });
    if (filters.status === 'active') query.andWhere('rule.is_active = true');
    if (filters.status === 'inactive') query.andWhere('rule.is_active = false');
    if (filters.search) query.andWhere('rule.name ILIKE :search', { search: `%${filters.search}%` });

    const [data, total] = await query
      .orderBy('rule.priority', 'DESC')
      .addOrderBy('rule.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { data, total, page, limit };
  }

  async createPricingRule(
    organizationId: string,
    userId: string,
    data: {
      type: DynamicPricingRuleType;
      name: string;
      description?: string;
      productId?: string;
      categoryId?: string;
      supplierId?: string;
      priority?: number;
      conditions: Record<string, any>;
      actions: Record<string, any>;
      validFrom?: Date;
      validTo?: Date;
      schedule?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<DynamicPricingRule> {
    await this.validateOrgAccess(userId, organizationId);

    const rule = this.pricingRuleRepo.create({
      organization_id: organizationId,
      type: data.type,
      name: data.name,
      description: data.description,
      product_id: data.productId,
      category_id: data.categoryId,
      supplier_id: data.supplierId,
      priority: data.priority || 0,
      conditions: data.conditions,
      actions: data.actions,
      valid_from: data.validFrom,
      valid_to: data.validTo,
      schedule: data.schedule,
      metadata: data.metadata,
      created_by: userId,
      is_active: true,
    });

    const saved = await this.pricingRuleRepo.save(rule);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'pricing_rule_created',
      resource_type: 'dynamic_pricing_rule',
      resource_id: saved.id,
      metadata: { type: data.type },
    });

    return saved;
  }

  async calculateDynamicPrice(
    organizationId: string,
    productId: string,
    context: {
      quantity: number;
      buyerId?: string;
      supplierId?: string;
      timestamp?: Date;
      currentPrice: number;
    },
  ): Promise<{ finalPrice: number; appliedRules: string[]; breakdown: Record<string, number> }> {
    const rules = await this.pricingRuleRepo.find({
      where: {
        organization_id: organizationId,
        is_active: true,
      },
      order: { priority: 'DESC' },
    });

    let finalPrice = context.currentPrice;
    const appliedRules: string[] = [];
    const breakdown: Record<string, number> = { base: context.currentPrice };

    const timestamp = context.timestamp || new Date();

    for (const rule of rules) {
      // Check validity period
      if (rule.valid_from && timestamp < rule.valid_from) continue;
      if (rule.valid_to && timestamp > rule.valid_to) continue;

      // Check product/category/supplier match
      if (rule.product_id && rule.product_id !== productId) continue;
      if (rule.supplier_id && rule.supplier_id !== context.supplierId) continue;

      // Check schedule
      if (rule.schedule && !this.isScheduleActive(rule.schedule, timestamp)) continue;

      // Evaluate conditions
      const conditionMet = this.evaluateConditions(rule.conditions, context);
      if (!conditionMet) continue;

      // Apply actions
      const result = this.applyActions(rule.actions, finalPrice, context);
      if (result.price !== finalPrice) {
        finalPrice = result.price;
        appliedRules.push(rule.id);
        breakdown[rule.name] = result.price;
      }
    }

    return { finalPrice, appliedRules, breakdown };
  }

  private isScheduleActive(schedule: Record<string, any>, timestamp: Date): boolean {
    // Simplified schedule check - in production, use cron parser
    const day = timestamp.getDay();
    const hour = timestamp.getHours();
    return schedule.days?.includes(day) && schedule.hours?.includes(hour);
  }

  private evaluateConditions(conditions: Record<string, any>, context: any): boolean {
    // Simplified condition evaluation
    for (const [key, value] of Object.entries(conditions)) {
      switch (key) {
        case 'min_quantity':
          if (context.quantity < value) return false;
          break;
        case 'max_quantity':
          if (context.quantity > value) return false;
          break;
        case 'buyer_tier':
          // Would check buyer's loyalty tier
          break;
        case 'time_of_day':
          // Would check current time
          break;
        case 'inventory_level':
          // Would check current inventory
          break;
      }
    }
    return true;
  }

  private applyActions(actions: Record<string, any>, currentPrice: number, context: any): { price: number } {
    let price = currentPrice;

    for (const [action, value] of Object.entries(actions)) {
      switch (action) {
        case 'discount_percentage':
          price = price * (1 - Number(value) / 100);
          break;
        case 'discount_amount':
          price = price - Number(value);
          break;
        case 'set_price':
          price = Number(value);
          break;
        case 'multiply':
          price = price * Number(value);
          break;
      }
    }

    return { price: Math.max(0, price) };
  }

  // ==================== PRICE QUOTES ====================

  async createPriceQuote(
    organizationId: string,
    userId: string,
    data: {
      productId: string;
      supplierId?: string;
      buyerId: string;
      quantity: number;
      unitPrice?: number;
      discountPercentage?: number;
      validUntil?: Date;
      notes?: string;
    },
  ): Promise<PriceQuote> {
    await this.validateOrgAccess(userId, organizationId);

    const product = await this.productRepo.findOne({ where: { id: data.productId } });
    if (!product) throw new NotFoundException('Product not found');

    const unitPrice = data.unitPrice || product.base_price;
    const totalPrice = unitPrice * data.quantity * (1 - (data.discountPercentage || 0) / 100);

    const quote = this.quoteRepo.create({
      organization_id: organizationId,
      product_id: data.productId,
      supplier_id: data.supplierId,
      buyer_id: data.buyerId,
      unit_price: unitPrice,
      quantity: data.quantity,
      total_price: totalPrice,
      discount_percentage: data.discountPercentage,
      valid_until: data.validUntil,
      notes: data.notes,
      status: 'pending',
    });

    const saved = await this.quoteRepo.save(quote);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'price_quote_created',
      resource_type: 'price_quote',
      resource_id: saved.id,
      metadata: { product_id: data.productId, total_price: totalPrice },
    });

    return saved;
  }

  async respondToQuote(
    organizationId: string,
    quoteId: string,
    userId: string,
    data: { status: 'accepted' | 'rejected' | 'countered'; counterPrice?: number; notes?: string },
  ): Promise<PriceQuote> {
    const quote = await this.quoteRepo.findOne({
      where: { id: quoteId, organization_id: organizationId },
    });
    if (!quote) throw new NotFoundException('Quote not found');

    if (quote.status !== 'pending') throw new BadRequestException('Quote already responded to');

    quote.status = data.status;
    quote.responded_at = new Date();
    quote.responded_by = userId;
    quote.notes = data.notes;

    if (data.status === 'countered' && data.counterPrice) {
      quote.unit_price = data.counterPrice;
      quote.total_price = data.counterPrice * quote.quantity * (1 - (quote.discount_percentage || 0) / 100);
    }

    const saved = await this.quoteRepo.save(quote);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'price_quote_responded',
      resource_type: 'price_quote',
      resource_id: quoteId,
      metadata: { status: data.status },
    });

    return saved;
  }

  // ==================== PROMOTIONS ====================

  async createPromotion(
    organizationId: string,
    userId: string,
    data: {
      type: MarketplacePromotion['type'];
      name: string;
      description?: string;
      discountConfig: Record<string, any>;
      applicableProducts?: string[];
      applicableCategories?: string[];
      applicableSuppliers?: string[];
      targetBuyers?: string[];
      conditions?: Record<string, any>;
      startDate: Date;
      endDate: Date;
      maxUses?: number;
      maxUsesPerBuyer?: number;
      metadata?: Record<string, any>;
    },
  ): Promise<MarketplacePromotion> {
    await this.validateOrgAccess(userId, organizationId);

    const promotion = this.promotionRepo.create({
      organization_id: organizationId,
      type: data.type,
      name: data.name,
      description: data.description,
      discount_config: data.discountConfig,
      applicable_products: data.applicableProducts,
      applicable_categories: data.applicableCategories,
      applicable_suppliers: data.applicableSuppliers,
      target_buyers: data.targetBuyers,
      conditions: data.conditions,
      start_date: data.startDate,
      end_date: data.endDate,
      max_uses: data.maxUses,
      max_uses_per_buyer: data.maxUsesPerBuyer,
      metadata: data.metadata,
      created_by: userId,
      status: 'draft',
    });

    const saved = await this.promotionRepo.save(promotion);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'promotion_created',
      resource_type: 'marketplace_promotion',
      resource_id: saved.id,
      metadata: { type: data.type },
    });

    return saved;
  }

  async getActivePromotions(
    organizationId: string,
    context: {
      productId?: string;
      categoryId?: string;
      supplierId?: string;
      buyerId?: string;
      quantity?: number;
      max_uses?: number;
      timestamp?: Date;
    },
  ): Promise<MarketplacePromotion[]> {
    const now = context.timestamp || new Date();
    const dateStr = now.toISOString().split('T')[0];

    const qb = this.promotionRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { org_id: organizationId })
      .andWhere('p.status = :status', { status: 'active' })
      .andWhere('p.start_date <= :date', { date: dateStr })
      .andWhere('p.end_date >= :date', { date: dateStr });

    if (context.productId) {
      qb.andWhere(
        '(p.applicable_products IS NULL OR p.applicable_products @> :productId)',
        { productId: JSON.stringify([context.productId]) },
      );
    }

    if (context.categoryId) {
      qb.andWhere(
        '(p.applicable_categories IS NULL OR p.applicable_categories @> :categoryId)',
        { category_id: JSON.stringify([context.categoryId]) },
      );
    }

    if (context.supplierId) {
      qb.andWhere(
        '(p.applicable_suppliers IS NULL OR p.applicable_suppliers @> :supplierId)',
        { supplierId: JSON.stringify([context.supplierId]) },
      );
    }

    if (context.buyerId) {
      qb.andWhere(
        '(p.target_buyers IS NULL OR p.target_buyers @> :buyerId)',
        { buyerId: JSON.stringify([context.buyerId]) },
      );
    }

    if (context.quantity) {
      qb.andWhere('(p.conditions->>\'min_quantity\')::int <= :quantity', { quantity: context.quantity });
    }

    if (context.max_uses) {
      qb.andWhere('(p.max_uses IS NULL OR p.current_uses < p.max_uses)');
    }

    return qb.orderBy('p.created_at', 'DESC').getMany();
  }

  // ==================== UTILITIES ====================

  private calculateMinIncrement(price: number): number {
    if (price < 100) return 1;
    if (price < 1000) return 5;
    if (price < 10000) return 10;
    if (price < 100000) return 50;
    return 100;
  }

  private async validateOrgAccess(userId: string, organization_id: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || user.organization_id !== organization_id) {
      throw new ForbiddenException('Access denied to organization');
    }
  }
}
