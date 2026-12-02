import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, ILike, MoreThanOrEqual, LessThanOrEqual, IsNull, Not, Between } from 'typeorm';
import { GroupBuy, GroupBuyStatus, GroupBuyType } from './entities/group-buy.entity';
import { GroupBuyParticipant, ParticipantStatus } from './entities/group-buy-participant.entity';
import {
  SupplierNetwork,
  SupplierNetworkStatus,
  ConnectionType,
} from './entities/supplier-network.entity';
import {
  MarketplaceDiscovery,
  MarketplaceRecommendation,
  DiscoveryType,
  DiscoverySource,
} from './entities/marketplace-discovery.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class MarketplaceNetworkService {
  private readonly logger = new Logger(MarketplaceNetworkService.name);

  constructor(
    @InjectRepository(GroupBuy)
    private readonly groupBuyRepo: Repository<GroupBuy>,
    @InjectRepository(GroupBuyParticipant)
    private readonly participantRepo: Repository<GroupBuyParticipant>,
    @InjectRepository(SupplierNetwork)
    private readonly supplierNetworkRepo: Repository<SupplierNetwork>,
    @InjectRepository(MarketplaceDiscovery)
    private readonly discoveryRepo: Repository<MarketplaceDiscovery>,
    @InjectRepository(MarketplaceRecommendation)
    private readonly recommendationRepo: Repository<MarketplaceRecommendation>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
  ) {}

  // ==================== GROUP BUYS ====================

  async createGroupBuy(data: {
    organizationId: string;
    product_id: string;
    organizer_organization_id: string;
    group_buy_type: string;
    title: string;
    description?: string;
    base_price: number;
    target_price?: number;
    minimum_price?: number;
    min_participants?: number;
    max_participants?: number;
    min_quantity_per_participant?: number;
    max_quantity_per_participant?: number;
    pricing_tiers?: any[];
    volume_discounts?: any[];
    shipping?: any;
    opens_at?: Date;
    closes_at?: Date;
    commitment_deadline?: Date;
    order_deadline?: Date;
    expected_delivery_date?: Date;
    allow_partial_fulfillment?: boolean;
    require_payment_upfront?: boolean;
    payment_terms?: any;
    participant_rewards?: any;
    supplier_terms?: any;
    created_by: string;
  }): Promise<GroupBuy> {
    const organization = await this.orgRepo.findOne({ where: { id: data.organizationId } });
    if (!organization) throw new NotFoundException('Organization not found');

    const product = await this.productRepo.findOne({ where: { id: data.product_id } });
    if (!product) throw new NotFoundException('Product not found');

    const organizerOrg = await this.orgRepo.findOne({ where: { id: data.organizer_organization_id } });
    if (!organizerOrg) throw new NotFoundException('Organizer organization not found');

    const groupBuy = this.groupBuyRepo.create({
      organization_id: data.organizationId,
      product_id: data.product_id,
      organizer_organization_id: data.organizer_organization_id,
      group_buy_type: data.group_buy_type as GroupBuyType,
      title: data.title,
      description: data.description,
      status: GroupBuyStatus.DRAFT,
      base_price: data.base_price,
      target_price: data.target_price,
      minimum_price: data.minimum_price,
      min_participants: data.min_participants,
      max_participants: data.max_participants,
      min_quantity_per_participant: data.min_quantity_per_participant,
      max_quantity_per_participant: data.max_quantity_per_participant,
      pricing_tiers: data.pricing_tiers,
      volume_discounts: data.volume_discounts,
      shipping: data.shipping,
      opens_at: data.opens_at,
      closes_at: data.closes_at,
      commitment_deadline: data.commitment_deadline,
      order_deadline: data.order_deadline,
      expected_delivery_date: data.expected_delivery_date,
      allow_partial_fulfillment: data.allow_partial_fulfillment,
      require_payment_upfront: data.require_payment_upfront,
      payment_terms: data.payment_terms,
      participant_rewards: data.participant_rewards,
      supplier_terms: data.supplier_terms,
      participant_count: 0,
      committed_participant_count: 0,
      total_quantity: 0,
      committed_quantity: 0,
      current_discount_percent: 0,
      estimated_savings: 0,
      created_by: data.created_by,
      updated_by: data.created_by,
    });

    const saved = await this.groupBuyRepo.save(groupBuy);
    this.logger.log(`Created group buy ${saved.title} (${saved.id})`);
    return saved;
  }

  async getGroupBuy(id: string, organizationId?: string): Promise<GroupBuy> {
    const qb = this.groupBuyRepo.createQueryBuilder('gb')
      .leftJoinAndSelect('gb.organization', 'organization')
      .leftJoinAndSelect('gb.product', 'product')
      .leftJoinAndSelect('gb.organizerOrganization', 'organizerOrg')
      .leftJoinAndSelect('gb.creator', 'creator')
      .leftJoinAndSelect('gb.updater', 'updater')
      .leftJoinAndSelect('gb.participants', 'participants')
      .leftJoinAndSelect('participants.organization', 'partOrg')
      .where('gb.id = :id', { id });

    if (organizationId) {
      qb.andWhere('gb.organization_id = :organizationId', { organizationId });
    }

    const groupBuy = await qb.getOne();
    if (!groupBuy) throw new NotFoundException('Group buy not found');
    return groupBuy;
  }

  async updateGroupBuy(id: string, data: any, user_id: string, organization_id: string): Promise<GroupBuy> {
    const groupBuy = await this.getGroupBuy(id, organization_id);
    Object.assign(groupBuy, data, { updated_by: user_id });
    return this.groupBuyRepo.save(groupBuy);
  }

  async publishGroupBuy(id: string, organization_id: string): Promise<GroupBuy> {
    const groupBuy = await this.getGroupBuy(id, organization_id);
    if (groupBuy.status !== GroupBuyStatus.DRAFT) {
      throw new BadRequestException('Only draft group buys can be published');
    }
    groupBuy.status = GroupBuyStatus.OPEN;
    groupBuy.opens_at = new Date();
    return this.groupBuyRepo.save(groupBuy);
  }

  async closeGroupBuy(id: string, organization_id: string): Promise<GroupBuy> {
    const groupBuy = await this.getGroupBuy(id, organization_id);
    groupBuy.status = GroupBuyStatus.COMMITTED;
    groupBuy.closes_at = new Date();
    return this.groupBuyRepo.save(groupBuy);
  }

  async listGroupBuys(query: any, organization_id: string): Promise<{ data: GroupBuy[]; total: number }> {
    const qb = this.groupBuyRepo.createQueryBuilder('gb')
      .leftJoinAndSelect('gb.organization', 'organization')
      .leftJoinAndSelect('gb.product', 'product')
      .leftJoinAndSelect('gb.organizerOrganization', 'organizerOrg')
      .where('gb.organization_id = :organization_id', { organization_id: organization_id });

    if (query.status) qb.andWhere('gb.status = :status', { status: query.status });
    if (query.product_id) qb.andWhere('gb.product_id = :product_id', { product_id: query.product_id });
    if (query.organizer_organization_id) qb.andWhere('gb.organizer_organization_id = :organizer_organization_id', { organizer_organization_id: query.organizer_organization_id });
    if (query.search) qb.andWhere('(gb.title ILIKE :search OR gb.description ILIKE :search)', { search: `%${query.search}%` });

    const page = query.page || 1;
    const pageSize = Math.min(query.page_size || 20, 100);
    qb.skip((page - 1) * pageSize).take(pageSize);
    qb.orderBy('gb.created_at', 'DESC');

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async joinGroupBuy(groupBuyId: string, data: {
    organizationId: string;
    quantity: number;
    referred_by?: string;
    delivery_address?: any;
    created_by: string;
  }): Promise<GroupBuyParticipant> {
    const groupBuy = await this.groupBuyRepo.findOne({ where: { id: groupBuyId } });
    if (!groupBuy) throw new NotFoundException('Group buy not found');

    if (groupBuy.status !== 'open' && groupBuy.status !== 'forming') {
      throw new BadRequestException('Group buy is not open for joining');
    }

    if (groupBuy.closes_at && new Date() > groupBuy.closes_at) {
      throw new BadRequestException('Group buy has closed');
    }

    if (groupBuy.max_participants && groupBuy.participant_count >= groupBuy.max_participants) {
      throw new BadRequestException('Group buy has reached maximum participants');
    }

    if (data.quantity < groupBuy.min_quantity_per_participant) {
      throw new BadRequestException(`Minimum quantity per participant is ${groupBuy.min_quantity_per_participant}`);
    }

    if (groupBuy.max_quantity_per_participant && data.quantity > groupBuy.max_quantity_per_participant) {
      throw new BadRequestException(`Maximum quantity per participant is ${groupBuy.max_quantity_per_participant}`);
    }

    // Check if already joined
    const existing = await this.participantRepo.findOne({
      where: { group_buy_id: groupBuyId, organization_id: data.organizationId },
    });
    if (existing) throw new BadRequestException('Already joined this group buy');

    // Calculate price based on current tier
    const newTotalQty = Number(groupBuy.total_quantity) + data.quantity;
    const pricing = this.calculateGroupBuyPrice(groupBuy, newTotalQty);

    const participant = this.participantRepo.create({
      group_buy_id: groupBuyId,
      organization_id: data.organizationId,
      quantity: data.quantity,
      committed_price: pricing.effective_price,
      discount_received_percent: pricing.discount_percent,
      savings_amount: (groupBuy.base_price - pricing.effective_price) * data.quantity,
      referred_by: data.referred_by,
      delivery_address: data.delivery_address,
      status: ParticipantStatus.INTERESTED,
      created_by: data.created_by,
    });

    const saved = await this.participantRepo.save(participant);

    // Update group buy stats
    await this.groupBuyRepo.increment({ id: groupBuyId }, 'participant_count', 1);
    await this.groupBuyRepo.increment({ id: groupBuyId }, 'total_quantity', data.quantity);

    // Recalculate pricing for all participants
    await this.recalculateGroupBuyPricing(groupBuyId);

    // Handle referral bonus
    if (data.referred_by) {
      await this.processReferralBonus(groupBuyId, data.referred_by, data.organizationId);
    }

    return saved;
  }

  async commitToGroupBuy(groupBuyId: string, organization_id: string, user_id: string): Promise<GroupBuyParticipant> {
    const participant = await this.participantRepo.findOne({
      where: { group_buy_id: groupBuyId, organization_id: organization_id },
    });
    if (!participant) throw new NotFoundException('Participant not found');

    const groupBuy = await this.groupBuyRepo.findOne({ where: { id: groupBuyId } });
    if (!groupBuy) throw new NotFoundException('Group buy not found');

    if (groupBuy.commitment_deadline && new Date() > groupBuy.commitment_deadline) {
      throw new BadRequestException('Commitment deadline has passed');
    }

    participant.status = ParticipantStatus.COMMITTED;
    participant.committed_at = new Date();
    participant.committed_price = groupBuy.current_pricing?.effective_price || participant.committed_price;

    const saved = await this.participantRepo.save(participant);

    // Update group buy committed stats
    await this.groupBuyRepo.increment({ id: groupBuyId }, 'committed_participant_count', 1);
    await this.groupBuyRepo.increment({ id: groupBuyId }, 'committed_quantity', participant.quantity );

    return saved;
  }

  async getGroupBuyParticipants(groupBuyId: string): Promise<GroupBuyParticipant[]> {
    return this.participantRepo.find({
      where: { group_buy_id: groupBuyId },
      relations: ['organization', 'referrer', 'creator'],
      order: { created_at: 'ASC' },
    });
  }

  private calculateGroupBuyPrice(groupBuy: GroupBuy, total_quantity: number): { effective_price: number; discount_percent: number } {
    let effectivePrice = groupBuy.base_price;
    let discountPercent = 0;

    // Check volume discounts
    if (groupBuy.volume_discounts) {
      for (const discount of groupBuy.volume_discounts) {
        if (total_quantity >= discount.threshold) {
          discountPercent = Math.max(discountPercent, discount.discount_percent);
        }
      }
    }

    // Check pricing tiers
    if (groupBuy.pricing_tiers) {
      for (const tier of groupBuy.pricing_tiers) {
        if (total_quantity >= tier.min_quantity && (!tier.max_quantity || total_quantity <= tier.max_quantity)) {
          effectivePrice = tier.price;
          discountPercent = tier.discount_percent;
          break;
        }
      }
    }

    // Apply target price floor
    if (groupBuy.minimum_price && effectivePrice < groupBuy.minimum_price) {
      effectivePrice = groupBuy.minimum_price;
      discountPercent = ((groupBuy.base_price - effectivePrice) / groupBuy.base_price) * 100;
    }

    // Apply target price
    if (groupBuy.target_price && effectivePrice > groupBuy.target_price) {
      effectivePrice = groupBuy.target_price;
      discountPercent = ((groupBuy.base_price - effectivePrice) / groupBuy.base_price) * 100;
    }

    return { effective_price: effectivePrice, discount_percent: discountPercent };
  }

  private async recalculateGroupBuyPricing(groupBuyId: string): Promise<void> {
    const groupBuy = await this.groupBuyRepo.findOne({ where: { id: groupBuyId } });
    if (!groupBuy) return;

    const participants = await this.participantRepo.find({ where: { group_buy_id: groupBuyId } });
    const totalQuantity = participants.reduce((sum, p) => sum + p.quantity, 0);

    const pricing = this.calculateGroupBuyPrice(groupBuy, totalQuantity);

    // Update group buy
    groupBuy.total_quantity = totalQuantity;
    groupBuy.current_pricing = {
      effective_price: pricing.effective_price,
      discount_percent: pricing.discount_percent,
    };
    groupBuy.current_discount_percent = pricing.discount_percent;
    groupBuy.estimated_savings = (groupBuy.base_price - pricing.effective_price) * totalQuantity;

    await this.groupBuyRepo.save(groupBuy);

    // Update all participants
    for (const participant of participants) {
      participant.committed_price = pricing.effective_price;
      participant.discount_received_percent = pricing.discount_percent;
      participant.savings_amount = (groupBuy.base_price - pricing.effective_price) * participant.quantity;
      await this.participantRepo.save(participant);
    }
  }

  private async processReferralBonus(groupBuyId: string, referrerId: string, referredId: string): Promise<void> {
    const groupBuy = await this.groupBuyRepo.findOne({ where: { id: groupBuyId } });
    if (!groupBuy?.participant_rewards?.referrer_bonus_percent) return;

    const referrer = await this.participantRepo.findOne({
      where: { group_buy_id: groupBuyId, organization_id: referrerId },
    });
    if (!referrer) return;

    const referred = await this.participantRepo.findOne({
      where: { group_buy_id: groupBuyId, organization_id: referredId },
    });
    if (!referred) return;

    const bonus = referred.committed_price * referred.quantity * (groupBuy.participant_rewards.referrer_bonus_percent / 100);
    referrer.referrer_bonus = Number(referrer.referrer_bonus) + bonus;
    await this.participantRepo.save(referrer);
  }

  // ==================== SUPPLIER NETWORK ====================

  async inviteSupplier(data: {
    buyer_organization_id: string;
    supplier_organization_id: string;
    connection_type?: string;
    terms?: any;
    categories?: any[];
    invited_by: string;
  }): Promise<SupplierNetwork> {
    const buyerOrg = await this.orgRepo.findOne({ where: { id: data.buyer_organization_id } });
    if (!buyerOrg) throw new NotFoundException('Buyer organization not found');

    const supplierOrg = await this.orgRepo.findOne({ where: { id: data.supplier_organization_id } });
    if (!supplierOrg) throw new NotFoundException('Supplier organization not found');

    const existing = await this.supplierNetworkRepo.findOne({
      where: { buyer_organization_id: data.buyer_organization_id, supplier_organization_id: data.supplier_organization_id },
    });
    if (existing) throw new BadRequestException('Connection already exists');

    const network = this.supplierNetworkRepo.create({
      ...data,
      status: SupplierNetworkStatus.PENDING,
      connection_type: (data.connection_type || 'direct') as ConnectionType,
      invited_by: data.invited_by,
      created_by: data.invited_by,
      updated_by: data.invited_by,
    });

    return this.supplierNetworkRepo.save(network);
  }

  async acceptInvitation(networkId: string, user_id: string): Promise<SupplierNetwork> {
    const network = await this.supplierNetworkRepo.findOne({ where: { id: networkId } });
    if (!network) throw new NotFoundException('Network invitation not found');

    network.status = SupplierNetworkStatus.ACTIVE;
    network.connection_type = ConnectionType.VERIFIED;
    network.approved_by = user_id;
    network.connected_at = new Date();
    network.approver = await this.userRepo.findOne({ where: { id: user_id } });
    network.updated_by = user_id;

    return this.supplierNetworkRepo.save(network);
  }

  async getSupplierNetwork(buyerId: string, supplierId: string): Promise<SupplierNetwork | null> {
    return this.supplierNetworkRepo.findOne({
      where: { buyer_organization_id: buyerId, supplier_organization_id: supplierId },
    });
  }

  async listSupplierNetworks(query: any, organization_id: string, isBuyer: boolean = true): Promise<{ data: SupplierNetwork[]; total: number }> {
    const qb = this.supplierNetworkRepo.createQueryBuilder('sn')
      .leftJoinAndSelect('sn.buyerOrganization', 'buyerOrg')
      .leftJoinAndSelect('sn.supplierOrganization', 'supplierOrg')
      .leftJoinAndSelect('sn.inviter', 'inviter')
      .leftJoinAndSelect('sn.approver', 'approver')
      .where(isBuyer 
        ? 'sn.buyer_organization_id = :organizationId' 
        : 'sn.supplier_organization_id = :organization_id', { organization_id: organization_id });

    if (query.status) qb.andWhere('sn.status = :status', { status: query.status });
    if (query.connection_type) qb.andWhere('sn.connection_type = :connection_type', { connection_type: query.connection_type });
    if (query.search) qb.andWhere('(buyerOrg.name ILIKE :search OR supplierOrg.name ILIKE :search)', { search: `%${query.search}%` });

    const page = query.page || 1;
    const pageSize = Math.min(query.page_size || 20, 100);
    qb.skip((page - 1) * pageSize).take(pageSize);
    qb.orderBy('sn.created_at', 'DESC');

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async updateSupplierNetworkPerformance(networkId: string, performance: any): Promise<SupplierNetwork> {
    const network = await this.supplierNetworkRepo.findOne({ where: { id: networkId } });
    if (!network) throw new NotFoundException('Network not found');

    network.performance = { ...network.performance, ...performance };
    network.last_interaction_at = new Date();
    network.updated_at = new Date();

    return this.supplierNetworkRepo.save(network);
  }

  // ==================== DISCOVERY & RECOMMENDATIONS ====================

  async trackDiscovery(data: {
    organizationId: string;
    user_id?: string;
    discovery_type: string;
    entity_type: string;
    entity_id: string;
    source: string;
    search_context?: any;
    referral?: any;
    session_id?: string;
    user_agent?: any;
    geo?: any;
    metadata?: any;
  }): Promise<MarketplaceDiscovery> {
    const discovery = this.discoveryRepo.create({
      organization_id: data.organizationId,
      user_id: data.user_id,
      discovery_type: data.discovery_type as DiscoveryType,
      entity_type: data.entity_type,
      entity_id: data.entity_id,
      source: data.source as DiscoverySource,
      search_context: data.search_context,
      referral: data.referral,
      session_id: data.session_id,
      user_agent: data.user_agent,
      geo: data.geo,
      metadata: data.metadata,
    });
    return this.discoveryRepo.save(discovery);
  }

  async getRecommendations(organizationId: string, userId?: string, limit: number = 10): Promise<MarketplaceRecommendation[]> {
    const qb = this.recommendationRepo.createQueryBuilder('rec')
      .where('rec.organization_id = :organizationId', { organizationId })
      .andWhere('rec.status = :status', { status: 'pending' })
      .andWhere('(rec.expires_at IS NULL OR rec.expires_at > :now)', { now: new Date() });

    if (userId) {
      qb.andWhere('(rec.user_id = :userId OR rec.user_id IS NULL)', { userId });
    }

    qb.orderBy('rec.score', 'DESC').limit(limit);
    return qb.getMany();
  }

  async markRecommendationShown(recommendationId: string): Promise<void> {
    await this.recommendationRepo.update(recommendationId, { status: 'shown', shown_at: new Date() });
  }

  async markRecommendationClicked(recommendationId: string): Promise<void> {
    await this.recommendationRepo.update(recommendationId, { status: 'clicked', clicked_at: new Date() });
  }

  async markRecommendationDismissed(recommendationId: string): Promise<void> {
    await this.recommendationRepo.update(recommendationId, { status: 'dismissed', dismissed_at: new Date() });
  }

  async markRecommendationConverted(recommendationId: string, conversion_entity_id: string): Promise<void> {
    await this.recommendationRepo.update(recommendationId, {
      status: 'converted',
    });

    await this.discoveryRepo.update(
      { entity_id: recommendationId, entity_type: 'recommendation' },
      { converted: true, converted_at: new Date(), conversion_type: 'recommendation', conversion_entity_id: conversion_entity_id }
    );
  }

  // ==================== ANALYTICS ====================

  async getGroupBuyStats(organizationId: string): Promise<any> {
    const stats = await this.groupBuyRepo
      .createQueryBuilder('gb')
      .where('gb.organization_id = :organizationId', { organizationId })
      .select([
        'COUNT(*) as total',
        'SUM(CASE WHEN gb.status = :open THEN 1 ELSE 0 END) as open',
        'SUM(CASE WHEN gb.status = :committed THEN 1 ELSE 0 END) as committed',
        'SUM(CASE WHEN gb.status = :completed THEN 1 ELSE 0 END) as completed',
        'SUM(gb.participant_count) as total_participants',
        'SUM(gb.committed_quantity) as total_committed_qty',
        'SUM(gb.estimated_savings) as total_estimated_savings',
      ])
      .setParameters({ open: 'open', committed: 'committed', completed: 'completed' })
      .getRawOne();

    const byType = await this.groupBuyRepo
      .createQueryBuilder('gb')
      .where('gb.organization_id = :organizationId', { organizationId })
      .select('gb.group_buy_type', 'type')
      .addSelect('COUNT(*)', 'count')
      .groupBy('gb.group_buy_type')
      .getRawMany();

    return {
      summary: stats,
      by_type: byType,
    };
  }

  async getSupplierNetworkStats(organizationId: string, isBuyer: boolean = true): Promise<any> {
    const field = isBuyer ? 'buyer_organization_id' : 'supplier_organization_id';
    
    const stats = await this.supplierNetworkRepo
      .createQueryBuilder('sn')
      .where(`sn.${field} = :organizationId`, { organizationId })
      .select([
        'COUNT(*) as total',
        'SUM(CASE WHEN sn.status = :active THEN 1 ELSE 0 END) as active',
        'SUM(CASE WHEN sn.status = :pending THEN 1 ELSE 0 END) as pending',
        'SUM(CASE WHEN sn.connection_type = :strategic THEN 1 ELSE 0 END) as strategic',
        'SUM(CASE WHEN sn.connection_type = :preferred THEN 1 ELSE 0 END) as preferred',
      ])
      .setParameters({ active: 'active', pending: 'pending', strategic: 'strategic', preferred: 'preferred' })
      .getRawOne();

    const byType = await this.supplierNetworkRepo
      .createQueryBuilder('sn')
      .where(`sn.${field} = :organizationId`, { organizationId })
      .select('sn.connection_type', 'type')
      .addSelect('COUNT(*)', 'count')
      .groupBy('sn.connection_type')
      .getRawMany();

    return {
      summary: stats,
      by_type: byType,
    };
  }

  async getDiscoveryStats(organizationId: string): Promise<any> {
    const stats = await this.discoveryRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId })
      .select([
        'COUNT(*) as total',
        'SUM(CASE WHEN d.converted = true THEN 1 ELSE 0 END) as converted',
        'COUNT(DISTINCT d.entity_id) as unique_entities_discovered',
        'COUNT(DISTINCT d.session_id) as sessions',
      ])
      .getRawOne();

    const byType = await this.discoveryRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId })
      .select('d.discovery_type', 'type')
      .addSelect('COUNT(*)', 'count')
      .groupBy('d.discovery_type')
      .getRawMany();

    const bySource = await this.discoveryRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId })
      .select('d.source', 'source')
      .addSelect('COUNT(*)', 'count')
      .groupBy('d.source')
      .getRawMany();

    const conversionRate = stats.total > 0 ? (Number(stats.converted) / Number(stats.total)) * 100 : 0;

    return {
      summary: { ...stats, conversion_rate: conversionRate },
      by_type: byType,
      by_source: bySource,
    };
  }
}
