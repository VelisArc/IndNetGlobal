import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, LessThan, Between, MoreThanOrEqual, Like } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { v4 as uuidv4 } from 'uuid';

import {
  BNNetworkNodeEntity,
  NetworkNodeType,
  NetworkNodeStatus,
  BNConnectionEntity,
  ConnectionType,
  ConnectionStatus,
  BNGroupBuyingEntity,
  GroupBuyingStatus,
  GroupBuyingRole,
  BNGroupBuyingParticipantEntity,
  BNGroupBuyingBidEntity,
  BNInvitationEntity,
  InvitationStatus,
  BNDiscoveryRequestEntity,
  DiscoveryIntent,
  BNDiscoveryResponseEntity,
  BNTransactionEntity,
  TransactionType,
  BNReviewEntity,
  BNConsortiumEntity,
  BNConsortiumMemberEntity,
  BNNetworkAnalyticsEntity,
  BNEntities,
} from './entities/business-network.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { ActivityService } from '../activity/activity.service';
import { LLMOrchestrationService } from '../llm-orchestration/llm-orchestration.service';
import { ModelPurpose } from '../llm-orchestration/entities/llm-orchestration.entity';

@Injectable()
export class BusinessNetworkService {
  private readonly logger = new Logger(BusinessNetworkService.name);

  constructor(
    @InjectRepository(BNNetworkNodeEntity)
    private readonly nodeRepo: Repository<BNNetworkNodeEntity>,
    @InjectRepository(BNConnectionEntity)
    private readonly connectionRepo: Repository<BNConnectionEntity>,
    @InjectRepository(BNGroupBuyingEntity)
    private readonly groupBuyRepo: Repository<BNGroupBuyingEntity>,
    @InjectRepository(BNGroupBuyingParticipantEntity)
    private readonly groupBuyParticipantRepo: Repository<BNGroupBuyingParticipantEntity>,
    @InjectRepository(BNGroupBuyingBidEntity)
    private readonly groupBuyBidRepo: Repository<BNGroupBuyingBidEntity>,
    @InjectRepository(BNInvitationEntity)
    private readonly invitationRepo: Repository<BNInvitationEntity>,
    @InjectRepository(BNDiscoveryRequestEntity)
    private readonly discoveryRequestRepo: Repository<BNDiscoveryRequestEntity>,
    @InjectRepository(BNDiscoveryResponseEntity)
    private readonly discoveryResponseRepo: Repository<BNDiscoveryResponseEntity>,
    @InjectRepository(BNTransactionEntity)
    private readonly transactionRepo: Repository<BNTransactionEntity>,
    @InjectRepository(BNReviewEntity)
    private readonly reviewRepo: Repository<BNReviewEntity>,
    @InjectRepository(BNConsortiumEntity)
    private readonly consortiumRepo: Repository<BNConsortiumEntity>,
    @InjectRepository(BNConsortiumMemberEntity)
    private readonly consortiumMemberRepo: Repository<BNConsortiumMemberEntity>,
    @InjectRepository(BNNetworkAnalyticsEntity)
    private readonly analyticsRepo: Repository<BNNetworkAnalyticsEntity>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    private readonly activityService: ActivityService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(forwardRef(() => LLMOrchestrationService))
    private readonly llmService: LLMOrchestrationService,
  ) {}

  // ==================== NETWORK NODE MANAGEMENT ====================

  async createNetworkNode(
    organizationId: string,
    userId: string,
    data: {
      nodeType: NetworkNodeType;
      displayName: string;
      legalName?: string;
      description?: string;
      website?: string;
      logoUrl?: string;
      industry?: string;
      subIndustry?: string;
      region?: string;
      country?: string;
      city?: string;
      address?: string;
      coordinates?: { lat: number; lng: number };
      employeeCount?: number;
      annualRevenueUsd?: number;
      certifications?: Array<{ name: string; issuer: string; validUntil: Date; certificateUrl: string }>;
      capabilities?: string[];
      productsServices?: Array<{ category: string; name: string; description: string; hsCode: string }>;
      preferredPaymentTerms?: string;
      preferredCurrencies?: string[];
      shippingRegions?: string[];
      minimumOrderValue?: number;
      maximumOrderValue?: number;
      leadTimeDays?: number;
      qualityStandards?: string[];
      networkPreferences?: BNNetworkNodeEntity['networkPreferences'];
      metadata?: Record<string, any>;
    },
  ): Promise<BNNetworkNodeEntity> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    // Check if node already exists
    const existing = await this.nodeRepo.findOne({ where: { organizationId } });
    if (existing) {
      throw new BadRequestException('Network node already exists for this organization');
    }

    const node = this.nodeRepo.create({
      organizationId,
      nodeType: data.nodeType,
      displayName: data.displayName,
      legalName: data.legalName,
      description: data.description,
      website: data.website,
      logoUrl: data.logoUrl,
      industry: data.industry,
      subIndustry: data.subIndustry,
      region: data.region,
      country: data.country,
      city: data.city,
      address: data.address as unknown as BNNetworkNodeEntity['address'],
      coordinates: data.coordinates,
      employeeCount: data.employeeCount,
      annualRevenueUsd: data.annualRevenueUsd,
      certifications: data.certifications as unknown as BNNetworkNodeEntity['certifications'],
      capabilities: data.capabilities,
      productsServices: data.productsServices as unknown as BNNetworkNodeEntity['productsServices'],
      preferredPaymentTerms: data.preferredPaymentTerms,
      preferredCurrencies: data.preferredCurrencies || ['USD'],
      shippingRegions: data.shippingRegions || [],
      minimumOrderValue: data.minimumOrderValue,
      maximumOrderValue: data.maximumOrderValue,
      leadTimeDays: data.leadTimeDays,
      qualityStandards: data.qualityStandards,
      networkPreferences: data.networkPreferences,
      metadata: data.metadata,
      status: NetworkNodeStatus.PENDING_VERIFICATION,
      isPublic: true,
      acceptsInvitations: true,
      reputationScore: 0,
      verificationLevel: 'basic',
      createdBy: userId,
    });

    const saved = await this.nodeRepo.save(node);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'bn.node.create',
      entityType: 'bn_network_node',
      entityId: saved.id,
      metadata: { nodeType: data.nodeType, displayName: data.displayName },
    });

    this.eventEmitter.emit('bn.node.created', { nodeId: saved.id, organizationId });

    return saved;
  }

  async getNetworkNode(organizationId: string): Promise<BNNetworkNodeEntity | null> {
    return this.nodeRepo.findOne({ where: { organizationId }, relations: ['organization'] });
  }

  async updateNetworkNode(
    organizationId: string,
    userId: string,
    data: Partial<BNNetworkNodeEntity>,
  ): Promise<BNNetworkNodeEntity> {
    const node = await this.nodeRepo.findOneByOrFail({ organizationId });
    Object.assign(node, data);
    const saved = await this.nodeRepo.save(node);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'bn.node.update',
      entityType: 'bn_network_node',
      entityId: node.id,
      metadata: data,
    });

    return saved;
  }

  async verifyNetworkNode(
    organizationId: string,
    adminId: string,
    nodeId: string,
    verificationLevel: 'basic' | 'enhanced' | 'premium',
  ): Promise<BNNetworkNodeEntity> {
    const node = await this.nodeRepo.findOneByOrFail({ id: nodeId });
    const admin = await this.userRepo.findOneByOrFail({ id: adminId });

    node.status = NetworkNodeStatus.VERIFIED;
    node.verificationLevel = verificationLevel;
    node.verifiedAt = new Date();
    node.verifiedBy = adminId;

    const saved = await this.nodeRepo.save(node);

    await this.auditService.log({
      organizationId,
      userId: adminId,
      action: 'bn.node.verify',
      entityType: 'bn_network_node',
      entityId: nodeId,
      metadata: { verificationLevel },
    });

    this.eventEmitter.emit('bn.node.verified', { nodeId, organizationId, verificationLevel });

    return saved;
  }

  async searchNetworkNodes(
    organizationId: string,
    filters: {
      nodeType?: NetworkNodeType;
      industry?: string;
      region?: string;
      country?: string;
      capabilities?: string[];
      certifications?: string[];
      minReputationScore?: number;
      minFinancialHealthScore?: number;
      status?: NetworkNodeStatus;
      isPublic?: boolean;
      search?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ nodes: BNNetworkNodeEntity[]; total: number }> {
    const query = this.nodeRepo.createQueryBuilder('node')
      .where('node.organizationId != :organizationId', { organizationId })
      .andWhere('node.status IN (:...statuses)', { 
        statuses: filters.status ? [filters.status] : [NetworkNodeStatus.VERIFIED, NetworkNodeStatus.ACTIVE] 
      });

    if (filters.isPublic !== false) {
      query.andWhere('node.isPublic = true');
    }

    if (filters.nodeType) {
      query.andWhere('node.nodeType = :nodeType', { nodeType: filters.nodeType });
    }
    if (filters.industry) {
      query.andWhere('node.industry = :industry', { industry: filters.industry });
    }
    if (filters.region) {
      query.andWhere('node.region = :region', { region: filters.region });
    }
    if (filters.country) {
      query.andWhere('node.country = :country', { country: filters.country });
    }
    if (filters.capabilities?.length) {
      query.andWhere('node.capabilities && :capabilities', { capabilities: filters.capabilities });
    }
    if (filters.certifications?.length) {
      query.andWhere('node.certifications @> :certs', { certs: filters.certifications });
    }
    if (filters.minReputationScore) {
      query.andWhere('node.reputationScore >= :minReputationScore', { minReputationScore: filters.minReputationScore });
    }
    if (filters.minFinancialHealthScore) {
      query.andWhere('node.financialHealthScore >= :minFinancialHealthScore', { minFinancialHealthScore: filters.minFinancialHealthScore });
    }
    if (filters.search) {
      query.andWhere(
        '(node.displayName ILIKE :search OR node.legalName ILIKE :search OR node.description ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    const total = await query.getCount();
    const nodes = await query
      .orderBy('node.reputationScore', 'DESC')
      .addOrderBy('node.createdAt', 'DESC')
      .skip(filters.offset || 0)
      .take(filters.limit || 50)
      .getMany();

    return { nodes, total };
  }

  async getRecommendedConnections(
    organizationId: string,
    limit: number = 10,
  ): Promise<BNNetworkNodeEntity[]> {
    const myNode = await this.nodeRepo.findOneByOrFail({ organizationId });
    
    // Use AI to recommend connections based on profile similarity
    const model = await this.llmService.getBestModelForTask(
      organizationId,
      ModelPurpose.SUPPLIER_EVALUATION,
      { minContextWindow: 8192 },
    );

    if (!model) {
      // Fallback to simple matching
      return this.findSimilarNodes(myNode, limit);
    }

    // Build recommendation prompt
    const candidates = await this.findSimilarNodes(myNode, 50);
    const candidateProfiles = candidates.map(n => ({
      id: n.id,
      nodeType: n.nodeType,
      industry: n.industry,
      capabilities: n.capabilities,
      productsServices: n.productsServices,
      region: n.region,
      reputationScore: n.reputationScore,
    }));

    const prompt = `Recommend top ${limit} business connections for:
    
My Profile:
- Type: ${myNode.nodeType}
- Industry: ${myNode.industry}
- Region: ${myNode.region}
- Capabilities: ${myNode.capabilities?.join(', ')}
- Products/Services: ${myNode.productsServices?.map(p => p.name).join(', ')}

Candidates:
${JSON.stringify(candidateProfiles, null, 2)}

Return JSON array of candidate IDs with match scores and reasoning.`;

    const execution = await this.llmService.executeChain(organizationId, 'system', '', {
      messages: [{ role: 'user', content: prompt }],
    }, { overrideModel: model.id });

    // Simplified - would parse AI response
    return candidates.slice(0, limit);
  }

  private async findSimilarNodes(node: BNNetworkNodeEntity, limit: number): Promise<BNNetworkNodeEntity[]> {
    return this.nodeRepo
      .createQueryBuilder('n')
      .where('n.organizationId != :organizationId', { organizationId: node.organizationId })
      .andWhere('n.status IN (:...statuses)', { statuses: [NetworkNodeStatus.VERIFIED, NetworkNodeStatus.ACTIVE] })
      .andWhere('n.isPublic = true')
      .andWhere(
        '(n.industry = :industry OR n.region = :region OR n.capabilities && :capabilities)',
        { 
          industry: node.industry, 
          region: node.region, 
          capabilities: node.capabilities || [] 
        },
      )
      .orderBy('n.reputationScore', 'DESC')
      .take(limit)
      .getMany();
  }

  // ==================== CONNECTIONS ====================

  async createConnection(
    organizationId: string,
    userId: string,
    data: {
      targetNodeId: string;
      connectionType: ConnectionType;
      terms?: BNConnectionEntity['terms'];
      message?: string;
    },
  ): Promise<BNConnectionEntity> {
    const sourceNode = await this.nodeRepo.findOneByOrFail({ organizationId });
    const targetNode = await this.nodeRepo.findOneByOrFail({ id: data.targetNodeId });

    if (sourceNode.id === targetNode.id) {
      throw new BadRequestException('Cannot connect to yourself');
    }

    // Check for existing connection
    const existing = await this.connectionRepo.findOne({
      where: [
        { sourceNodeId: sourceNode.id, targetNodeId: targetNode.id },
        { sourceNodeId: targetNode.id, targetNodeId: sourceNode.id },
      ],
    });

    if (existing) {
      throw new BadRequestException('Connection already exists');
    }

    const connection = this.connectionRepo.create({
      sourceNodeId: sourceNode.id,
      targetNodeId: targetNode.id,
      connectionType: data.connectionType,
      status: targetNode.networkPreferences?.autoAcceptConnections 
        ? ConnectionStatus.ACTIVE 
        : ConnectionStatus.PENDING,
      initiatedBy: userId,
      terms: data.terms,
      startedAt: targetNode.networkPreferences?.autoAcceptConnections ? new Date() : null,
    });

    const saved = await this.connectionRepo.save(connection);

    // Send invitation if not auto-accepted
    if (connection.status === ConnectionStatus.PENDING) {
      await this.sendConnectionInvitation(saved.id, data.message);
    } else {
      this.eventEmitter.emit('bn.connection.established', { connectionId: saved.id, organizationId });
    }

    await this.auditService.log({
      organizationId,
      userId,
      action: 'bn.connection.create',
      entityType: 'bn_connection',
      entityId: saved.id,
      metadata: { targetNodeId: data.targetNodeId, connectionType: data.connectionType },
    });

    return saved;
  }

  private async sendConnectionInvitation(connectionId: string, message?: string): Promise<void> {
    const connection = await this.connectionRepo.findOneByOrFail({ id: connectionId });
    
    const invitation = this.invitationRepo.create({
      fromNodeId: connection.sourceNodeId,
      toNodeId: connection.targetNodeId,
      invitationType: 'connection',
      subject: `Connection Request: ${connection.connectionType}`,
      message,
      connectionType: connection.connectionType,
      proposedTerms: connection.terms,
      status: InvitationStatus.PENDING,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
      createdBy: connection.initiatedBy,
    });

    await this.invitationRepo.save(invitation);

    // Notify target node
    const targetNode = await this.nodeRepo.findOneByOrFail({ id: connection.targetNodeId });
    await this.notificationService.sendNotification({
      organization_id: targetNode.organizationId,
      type: 'bn_connection_invitation',
      title: `New Connection Request`,
      message: `You have a new connection request from ${connection.sourceNodeId}`,
      priority: 'medium',
      resource_type: 'bn_invitation',
      resource_id: invitation.id,
    });
  }

  async respondToInvitation(
    organizationId: string,
    userId: string,
    invitationId: string,
    response: { accept: boolean; message?: string },
  ): Promise<BNInvitationEntity> {
    const invitation = await this.invitationRepo.findOne({
      where: { id: invitationId },
      relations: ['fromNode', 'toNode'],
    });

    if (!invitation || invitation.toNode.organizationId !== organizationId) {
      throw new NotFoundException('Invitation not found');
    }

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException('Invitation already responded to');
    }

    invitation.status = response.accept ? InvitationStatus.ACCEPTED : InvitationStatus.DECLINED;
    invitation.respondedAt = new Date();
    invitation.responseMessage = response.message;

    await this.invitationRepo.save(invitation);

    if (response.accept) {
      // Activate connection
      const connection = await this.connectionRepo.findOne({
        where: { 
          sourceNodeId: invitation.fromNodeId, 
          targetNodeId: invitation.toNodeId,
          connectionType: invitation.connectionType as ConnectionType,
        },
      });

      if (connection) {
        connection.status = ConnectionStatus.ACTIVE;
        connection.startedAt = new Date();
        await this.connectionRepo.save(connection);

        this.eventEmitter.emit('bn.connection.established', { 
          connectionId: connection.id, 
          organizationId: invitation.toNode.organizationId 
        });
      }
    }

    // Notify sender
    await this.notificationService.sendNotification({
      organization_id: invitation.toNode.organizationId,
      type: response.accept ? 'bn_connection_accepted' : 'bn_connection_declined',
      title: response.accept ? 'Connection Accepted' : 'Connection Declined',
      message: `Your connection request was ${response.accept ? 'accepted' : 'declined'}`,
      priority: 'medium',
      resource_type: 'bn_invitation',
      resource_id: invitation.id,
    });

    await this.auditService.log({
      organizationId,
      userId,
      action: 'bn.invitation.respond',
      entityType: 'bn_invitation',
      entityId: invitationId,
      metadata: { accepted: response.accept },
    });

    return invitation;
  }

  async getConnections(
    organizationId: string,
    filters?: { status?: ConnectionStatus; connectionType?: ConnectionType; limit?: number; offset?: number },
  ): Promise<{ connections: BNConnectionEntity[]; total: number }> {
    const node = await this.nodeRepo.findOneByOrFail({ organizationId });

    const query = this.connectionRepo.createQueryBuilder('conn')
      .where('(conn.sourceNodeId = :nodeId OR conn.targetNodeId = :nodeId)', { nodeId: node.id })
      .leftJoinAndSelect('conn.sourceNode', 'sourceNode')
      .leftJoinAndSelect('conn.targetNode', 'targetNode');

    if (filters?.status) {
      query.andWhere('conn.status = :status', { status: filters.status });
    }
    if (filters?.connectionType) {
      query.andWhere('conn.connectionType = :connectionType', { connectionType: filters.connectionType });
    }

    const total = await query.getCount();
    const connections = await query
      .orderBy('conn.createdAt', 'DESC')
      .skip(filters?.offset || 0)
      .take(filters?.limit || 50)
      .getMany();

    return { connections, total };
  }

  async terminateConnection(
    organizationId: string,
    userId: string,
    connectionId: string,
    reason: string,
  ): Promise<BNConnectionEntity> {
    const connection = await this.connectionRepo.findOne({
      where: { id: connectionId },
      relations: ['sourceNode', 'targetNode'],
    });

    if (!connection || (connection.sourceNode.organizationId !== organizationId && connection.targetNode.organizationId !== organizationId)) {
      throw new NotFoundException('Connection not found');
    }

    connection.status = ConnectionStatus.TERMINATED;
    connection.terminatedAt = new Date();
    connection.terminationReason = reason;

    const saved = await this.connectionRepo.save(connection);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'bn.connection.terminate',
      entityType: 'bn_connection',
      entityId: connectionId,
      metadata: { reason },
    });

    return saved;
  }

  // ==================== GROUP BUYING ====================

  async createGroupBuy(
    organizationId: string,
    userId: string,
    data: {
      title: string;
      description?: string;
      category: string;
      subCategory?: string;
      productSpecification: BNGroupBuyingEntity['productSpecification'];
      targetQuantity: number;
      quantityUnit: string;
      estimatedUnitPrice?: number;
      currency?: string;
      deliveryLocation: BNGroupBuyingEntity['deliveryLocation'];
      deliveryDate?: Date;
      paymentTerms?: string;
      minimumParticipants?: number;
      maximumParticipants?: number;
      deadline: Date;
      metadata?: Record<string, any>;
    },
  ): Promise<BNGroupBuyingEntity> {
    const organizerNode = await this.nodeRepo.findOneByOrFail({ organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    if (organizerNode.nodeType !== NetworkNodeType.BUYER && organizerNode.nodeType !== NetworkNodeType.PLATFORM) {
      throw new ForbiddenException('Only buyers can organize group buys');
    }

    const groupBuy = this.groupBuyRepo.create({
      organizerNodeId: organizerNode.id,
      title: data.title,
      description: data.description,
      category: data.category,
      subCategory: data.subCategory,
      productSpecification: data.productSpecification,
      targetQuantity: data.targetQuantity,
      quantityUnit: data.quantityUnit,
      estimatedUnitPrice: data.estimatedUnitPrice,
      currency: data.currency || 'USD',
      deliveryLocation: data.deliveryLocation,
      deliveryDate: data.deliveryDate,
      paymentTerms: data.paymentTerms,
      minimumParticipants: data.minimumParticipants || 2,
      maximumParticipants: data.maximumParticipants,
      deadline: data.deadline,
      status: GroupBuyingStatus.FORMING,
      metadata: data.metadata,
      createdBy: userId,
    });

    const saved = await this.groupBuyRepo.save(groupBuy);

    // Add organizer as participant
    const organizerParticipant = this.groupBuyParticipantRepo.create({
      groupBuyingId: saved.id,
      nodeId: organizerNode.id,
      role: GroupBuyingRole.ORGANIZER,
      committedQuantity: data.targetQuantity,
      status: 'committed',
    });
    await this.groupBuyParticipantRepo.save(organizerParticipant);

    // Update status to OPEN
    saved.status = GroupBuyingStatus.OPEN;
    await this.groupBuyRepo.save(saved);

    // Notify potential participants
    await this.notifyPotentialParticipants(saved.id);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'bn.group_buy.create',
      entityType: 'bn_group_buying',
      entityId: saved.id,
    });

    this.eventEmitter.emit('bn.group_buy.created', { groupBuyId: saved.id, organizationId });

    return saved;
  }

  private async notifyPotentialParticipants(groupBuyId: string): Promise<void> {
    const groupBuy = await this.groupBuyRepo.findOneOrFail({
      where: { id: groupBuyId },
      relations: ['organizerNode'],
    });
    
    // Find matching suppliers
    const { nodes: suppliers } = await this.searchNetworkNodes(groupBuy.organizerNode.organizationId, {
      nodeType: NetworkNodeType.SUPPLIER,
      industry: groupBuy.category,
      capabilities: groupBuy.productSpecification.specifications ? Object.keys(groupBuy.productSpecification.specifications) : [],
      limit: 100,
    });

    for (const supplier of suppliers) {
      if (supplier.acceptsInvitations) {
        const invitation = this.invitationRepo.create({
          organizationId: groupBuy.organizerNode?.organizationId ?? supplier.organizationId,
          fromNodeId: groupBuy.organizerNodeId,
          toNodeId: supplier.id,
          invitationType: 'group_buying',
          subject: `Group Buying Opportunity: ${groupBuy.title}`,
          message: `You're invited to participate in a group buy for ${groupBuy.productSpecification.name}`,
          proposedTerms: {
            groupBuyingId: groupBuyId,
            targetQuantity: groupBuy.targetQuantity,
            estimatedUnitPrice: groupBuy.estimatedUnitPrice,
            currency: groupBuy.currency,
            deadline: groupBuy.deadline,
          } as Partial<BNInvitationEntity>['proposedTerms'],
          status: InvitationStatus.PENDING,
          expiresAt: groupBuy.deadline,
          createdBy: groupBuy.createdBy,
        });
        await this.invitationRepo.save(invitation);
      }
    }
  }

  async joinGroupBuy(
    organizationId: string,
    userId: string,
    groupBuyId: string,
    data: {
      committedQuantity: number;
      maxPricePerUnit?: number;
      deliveryLocation?: BNGroupBuyingParticipantEntity['deliveryLocation'];
      specialRequirements?: string;
      role?: GroupBuyingRole;
    },
  ): Promise<BNGroupBuyingParticipantEntity> {
    const groupBuy = await this.groupBuyRepo.findOneByOrFail({ id: groupBuyId });
    const node = await this.nodeRepo.findOneByOrFail({ organizationId });

    if (groupBuy.status !== GroupBuyingStatus.OPEN && groupBuy.status !== GroupBuyingStatus.FORMING) {
      throw new BadRequestException('Group buy is not open for participation');
    }

    if (groupBuy.maximumParticipants) {
      const participantCount = await this.groupBuyParticipantRepo.count({ where: { groupBuyingId: groupBuyId } });
      if (participantCount >= groupBuy.maximumParticipants) {
        throw new BadRequestException('Maximum participants reached');
      }
    }

    // Check if already participating
    const existing = await this.groupBuyParticipantRepo.findOne({
      where: { groupBuyingId: groupBuyId, nodeId: node.id },
    });
    if (existing) {
      throw new BadRequestException('Already participating in this group buy');
    }

    const participant = this.groupBuyParticipantRepo.create({
      groupBuyingId: groupBuyId,
      nodeId: node.id,
      role: data.role || GroupBuyingRole.PARTICIPANT,
      committedQuantity: data.committedQuantity,
      maxPricePerUnit: data.maxPricePerUnit,
      deliveryLocation: data.deliveryLocation,
      specialRequirements: data.specialRequirements,
      status: GroupBuyingStatus.COMMITTED,
    });

    const saved = await this.groupBuyParticipantRepo.save(participant);

    // Update group buy committed quantity
    groupBuy.targetQuantity = Number(groupBuy.targetQuantity) + data.committedQuantity;
    await this.groupBuyRepo.save(groupBuy);

    // Check if minimum participants reached
    const participantCount = await this.groupBuyParticipantRepo.count({ where: { groupBuyingId: groupBuyId } });
    if (participantCount >= groupBuy.minimumParticipants && groupBuy.status === GroupBuyingStatus.FORMING) {
      groupBuy.status = GroupBuyingStatus.OPEN;
      await this.groupBuyRepo.save(groupBuy);
    }

    await this.auditService.log({
      organizationId,
      userId,
      action: 'bn.group_buy.join',
      entityType: 'bn_group_buying_participant',
      entityId: saved.id,
    });

    this.eventEmitter.emit('bn.group_buy.participant_joined', { groupBuyId, participantId: saved.id });

    return saved;
  }

  async submitGroupBuyBid(
    organizationId: string,
    userId: string,
    groupBuyId: string,
    data: {
      unitPrice: number;
      currency?: string;
      availableQuantity: number;
      deliveryLeadTimeDays: number;
      paymentTerms?: string;
      warrantyTerms?: string;
      certificationsProvided?: string[];
      technicalCompliance?: Record<string, boolean>;
      esgCommitments?: string;
    },
  ): Promise<BNGroupBuyingBidEntity> {
    const groupBuy = await this.groupBuyRepo.findOneByOrFail({ id: groupBuyId });
    const supplierNode = await this.nodeRepo.findOneByOrFail({ organizationId });

    if (supplierNode.nodeType !== NetworkNodeType.SUPPLIER) {
      throw new ForbiddenException('Only suppliers can submit bids');
    }

    if (groupBuy.status !== GroupBuyingStatus.OPEN) {
      throw new BadRequestException('Group buy is not accepting bids');
    }

    const existing = await this.groupBuyBidRepo.findOne({
      where: { groupBuyingId: groupBuyId, supplierNodeId: supplierNode.id },
    });
    if (existing) {
      throw new BadRequestException('Bid already submitted');
    }

    const bid = this.groupBuyBidRepo.create({
      groupBuyingId: groupBuyId,
      supplierNodeId: supplierNode.id,
      unitPrice: data.unitPrice,
      currency: data.currency || groupBuy.currency,
      availableQuantity: data.availableQuantity,
      deliveryLeadTimeDays: data.deliveryLeadTimeDays,
      paymentTerms: data.paymentTerms,
      warrantyTerms: data.warrantyTerms,
      certificationsProvided: data.certificationsProvided,
      technicalCompliance: data.technicalCompliance,
      esgCommitments: data.esgCommitments as unknown as BNGroupBuyingBidEntity['esgCommitments'],
      status: 'submitted',
    });

    const saved = await this.groupBuyBidRepo.save(bid);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'bn.group_buy.bid',
      entityType: 'bn_group_buying_bid',
      entityId: saved.id,
    });

    return saved;
  }

  async evaluateGroupBuyBids(
    organizationId: string,
    userId: string,
    groupBuyId: string,
    evaluations: Array<{
      bidId: string;
      score: number;
      notes?: string;
      status: 'shortlisted' | 'awarded' | 'rejected';
    }>,
  ): Promise<BNGroupBuyingBidEntity[]> {
    const groupBuy = await this.groupBuyRepo.findOneByOrFail({ id: groupBuyId });

    if (groupBuy.organizerNode.organizationId !== organizationId) {
      throw new ForbiddenException('Only organizer can evaluate bids');
    }

    const updatedBids: BNGroupBuyingBidEntity[] = [];

    for (const evaluation of evaluations) {
      const bid = await this.groupBuyBidRepo.findOneOrFail({
        where: { id: evaluation.bidId, groupBuyingId: groupBuyId },
        relations: ['supplierNode'],
      });
      bid.status = evaluation.status;

      if (evaluation.status === 'awarded') {
        bid.status = 'awarded';
        bid.finalUnitPrice = bid.unitPrice;
        bid.awardedAt = new Date();
        groupBuy.status = GroupBuyingStatus.AWARDED;
        await this.groupBuyRepo.save(groupBuy);

        // Notify awarded supplier
        await this.notificationService.sendNotification({
          organization_id: organizationId,
          type: 'bn_group_buy_awarded',
          title: `Group Buy Awarded: ${groupBuy.title}`,
          message: `Your bid has been awarded for ${groupBuy.title}`,
          priority: 'high',
          resource_type: 'bn_group_buying_bid',
          resource_id: bid.id,
        });
      }

      const saved = await this.groupBuyBidRepo.save(bid);
      updatedBids.push(saved);
    }

    await this.auditService.log({
      organizationId,
      userId,
      action: 'bn.group_buy.evaluate',
      entityType: 'bn_group_buying',
      entityId: groupBuyId,
    });

    return updatedBids;
  }

  async getGroupBuys(
    organizationId: string,
    filters?: { status?: GroupBuyingStatus; category?: string; limit?: number; offset?: number },
  ): Promise<{ groupBuys: BNGroupBuyingEntity[]; total: number }> {
    const node = await this.nodeRepo.findOneByOrFail({ organizationId });

    const query = this.groupBuyRepo.createQueryBuilder('gb')
      .where('gb.organizerNodeId = :nodeId OR EXISTS (SELECT 1 FROM bn_group_buying_participants p WHERE p.group_buy_id = gb.id AND p.node_id = :nodeId)', { nodeId: node.id })
      .leftJoinAndSelect('gb.organizerNode', 'organizerNode')
      .leftJoinAndSelect('gb.supplierNode', 'supplierNode');

    if (filters?.status) {
      query.andWhere('gb.status = :status', { status: filters.status });
    }
    if (filters?.category) {
      query.andWhere('gb.category = :category', { category: filters.category });
    }

    const total = await query.getCount();
    const groupBuys = await query
      .orderBy('gb.createdAt', 'DESC')
      .skip(filters?.offset || 0)
      .take(filters?.limit || 50)
      .getMany();

    return { groupBuys, total };
  }

  // ==================== DISCOVERY ====================

  async createDiscoveryRequest(
    organizationId: string,
    userId: string,
    data: {
      intent: DiscoveryIntent;
      title: string;
      description: string;
      category: string;
      subCategory?: string;
      specifications?: Record<string, any>;
      quantity?: number;
      quantityUnit?: string;
      budgetMin?: number;
      budgetMax?: number;
      currency?: string;
      preferredRegion?: string;
      preferredCountries?: string[];
      requiredCertifications?: string[];
      timeline?: string;
      isAnonymous?: boolean;
      matchCriteria?: BNDiscoveryRequestEntity['matchCriteria'];
      metadata?: Record<string, any>;
    },
  ): Promise<BNDiscoveryRequestEntity> {
    const requesterNode = await this.nodeRepo.findOneByOrFail({ organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    const request = this.discoveryRequestRepo.create({
      requesterNodeId: requesterNode.id,
      intent: data.intent,
      title: data.title,
      description: data.description,
      category: data.category,
      subCategory: data.subCategory,
      specifications: data.specifications,
      quantity: data.quantity,
      quantityUnit: data.quantityUnit,
      budgetMin: data.budgetMin,
      budgetMax: data.budgetMax,
      currency: data.currency || 'USD',
      preferredRegion: data.preferredRegion,
      preferredCountries: data.preferredCountries || [],
      requiredCertifications: data.requiredCertifications,
      timeline: data.timeline,
      isAnonymous: data.isAnonymous || false,
      matchCriteria: data.matchCriteria,
      metadata: data.metadata,
      status: 'open',
      createdBy: userId,
    });

    const saved = await this.discoveryRequestRepo.save(request);

    // Find and notify matches
    await this.findAndNotifyMatches(saved.id);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'bn.discovery.create',
      entityType: 'bn_discovery_request',
      entityId: saved.id,
    });

    return saved;
  }

  private async findAndNotifyMatches(requestId: string): Promise<void> {
    const request = await this.discoveryRequestRepo.findOneByOrFail({ id: requestId });
    const requesterNode = await this.nodeRepo.findOneByOrFail({ id: request.requesterNodeId });

    const { nodes: matches } = await this.searchNetworkNodes(requesterNode.organizationId, {
      nodeType: request.intent === DiscoveryIntent.SOURCING ? NetworkNodeType.SUPPLIER : NetworkNodeType.BUYER,
      industry: request.category,
      capabilities: request.specifications ? Object.keys(request.specifications) : [],
      certifications: request.requiredCertifications,
      region: request.preferredRegion,
      country: request.preferredCountries[0],
      minReputationScore: request.matchCriteria?.minReputationScore,
      minFinancialHealthScore: request.matchCriteria?.minFinancialHealthScore,
      limit: 50,
    });

    request.matchesCount = matches.length;
    await this.discoveryRequestRepo.save(request);

    for (const match of matches) {
      if (match.acceptsInvitations) {
        const invitation = this.invitationRepo.create({
          fromNodeId: request.requesterNodeId,
          toNodeId: match.id,
          invitationType: 'discovery',
          subject: `Discovery Match: ${request.title}`,
          message: `You've been matched with a discovery request for ${request.category}`,
          proposedTerms: {
            intent: request.intent,
            category: request.category,
            budget: { min: request.budgetMin, max: request.budgetMax, currency: request.currency },
            timeline: request.timeline,
          },
          status: InvitationStatus.PENDING,
          expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
          createdBy: request.createdBy,
        });
        await this.invitationRepo.save(invitation);
      }
    }
  }

  async respondToDiscoveryRequest(
    organizationId: string,
    userId: string,
    requestId: string,
    data: {
      responseType: 'interest' | 'proposal' | 'question' | 'decline';
      message?: string;
      proposedTerms?: Record<string, any>;
    },
  ): Promise<BNDiscoveryResponseEntity> {
    const request = await this.discoveryRequestRepo.findOneByOrFail({ id: requestId });
    const responderNode = await this.nodeRepo.findOneByOrFail({ organizationId });

    const existing = await this.discoveryResponseRepo.findOne({
      where: { discoveryRequestId: requestId, responderNodeId: responderNode.id },
    });
    if (existing) {
      throw new BadRequestException('Already responded to this request');
    }

    const response = this.discoveryResponseRepo.create({
      discoveryRequestId: requestId,
      responderNodeId: responderNode.id,
      responseType: data.responseType,
      message: data.message,
      proposedTerms: data.proposedTerms,
      status: 'pending',
      createdBy: userId,
    });

    const saved = await this.discoveryResponseRepo.save(response);

    request.responsesCount += 1;
    await this.discoveryRequestRepo.save(request);

    // Notify requester
    await this.notificationService.sendNotification({
      organization_id: organizationId,
      type: 'bn_discovery_response',
      title: `New Response to Discovery Request`,
      message: `${responderNode.displayName} responded to your discovery request: ${request.title}`,
      priority: 'medium',
      resource_type: 'bn_discovery_response',
      resource_id: saved.id,
    });

    await this.auditService.log({
      organizationId,
      userId,
      action: 'bn.discovery.respond',
      entityType: 'bn_discovery_response',
      entityId: saved.id,
    });

    return saved;
  }

  async getDiscoveryRequests(
    organizationId: string,
    filters?: { intent?: DiscoveryIntent; status?: string; category?: string; limit?: number; offset?: number },
  ): Promise<{ requests: BNDiscoveryRequestEntity[]; total: number }> {
    const node = await this.nodeRepo.findOneByOrFail({ organizationId });

    const query = this.discoveryRequestRepo.createQueryBuilder('req')
      .where('req.requesterNodeId = :nodeId', { nodeId: node.id })
      .leftJoinAndSelect('req.requesterNode', 'requesterNode');

    if (filters?.intent) {
      query.andWhere('req.intent = :intent', { intent: filters.intent });
    }
    if (filters?.status) {
      query.andWhere('req.status = :status', { status: filters.status });
    }
    if (filters?.category) {
      query.andWhere('req.category = :category', { category: filters.category });
    }

    const total = await query.getCount();
    const requests = await query
      .orderBy('req.createdAt', 'DESC')
      .skip(filters?.offset || 0)
      .take(filters?.limit || 50)
      .getMany();

    return { requests, total };
  }

  // ==================== REVIEWS & REPUTATION ====================

  async createReview(
    organizationId: string,
    userId: string,
    data: {
      revieweeNodeId: string;
      connectionId?: string;
      transactionId?: string;
      rating: number;
      title?: string;
      comment?: string;
      categories?: BNReviewEntity['categories'];
      isPublic?: boolean;
    },
  ): Promise<BNReviewEntity> {
    const reviewerNode = await this.nodeRepo.findOneByOrFail({ organizationId });
    const revieweeNode = await this.nodeRepo.findOneByOrFail({ id: data.revieweeNodeId });

    if (reviewerNode.id === revieweeNode.id) {
      throw new BadRequestException('Cannot review yourself');
    }

    // Check for existing review
    const existing = await this.reviewRepo.findOne({
      where: { reviewerNodeId: reviewerNode.id, revieweeNodeId: revieweeNode.id },
    });
    if (existing) {
      throw new BadRequestException('Review already exists');
    }

    // Verify connection or transaction exists
    if (data.connectionId) {
      const connection = await this.connectionRepo.findOneByOrFail({ id: data.connectionId });
      if (connection.sourceNodeId !== reviewerNode.id || connection.targetNodeId !== revieweeNode.id) {
        throw new BadRequestException('Invalid connection for review');
      }
    }

    const review = this.reviewRepo.create({
      reviewerNodeId: reviewerNode.id,
      revieweeNodeId: revieweeNode.id,
      connectionId: data.connectionId,
      transactionId: data.transactionId,
      rating: data.rating,
      title: data.title,
      comment: data.comment,
      categories: data.categories,
      isPublic: data.isPublic !== false,
      isVerified: !!data.transactionId,
      createdBy: userId,
    });

    const saved = await this.reviewRepo.save(review);

    // Update reviewee's reputation score
    await this.updateReputationScore(revieweeNode.id);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'bn.review.create',
      entityType: 'bn_review',
      entityId: saved.id,
    });

    return saved;
  }

  private async updateReputationScore(nodeId: string): Promise<void> {
    const reviews = await this.reviewRepo.find({
      where: { revieweeNodeId: nodeId, isPublic: true },
    });

    if (reviews.length === 0) return;

    const avgRating = reviews.reduce((sum, r) => sum + Number(r.rating), 0) / reviews.length;
    const reviewCount = reviews.length;

    // Weighted score: rating * log(reviewCount + 1)
    const reputationScore = avgRating * Math.log(reviewCount + 1) * 10; // Scale to 0-100

    await this.nodeRepo.update(nodeId, { reputationScore: Math.min(reputationScore, 100) });
  }

  async getReviews(
    organizationId: string,
    filters?: { revieweeNodeId?: string; reviewerNodeId?: string; minRating?: number; limit?: number; offset?: number },
  ): Promise<{ reviews: BNReviewEntity[]; total: number }> {
    const query = this.reviewRepo.createQueryBuilder('review')
      .where('review.revieweeNodeId IN (SELECT id FROM bn_network_nodes WHERE organization_id = :orgId)', { orgId: organizationId })
      .orWhere('review.reviewerNodeId IN (SELECT id FROM bn_network_nodes WHERE organization_id = :orgId)', { orgId: organizationId })
      .leftJoinAndSelect('review.reviewerNode', 'reviewerNode')
      .leftJoinAndSelect('review.revieweeNode', 'revieweeNode')
      .andWhere('review.isPublic = true');

    if (filters?.revieweeNodeId) {
      query.andWhere('review.revieweeNodeId = :revieweeNodeId', { revieweeNodeId: filters.revieweeNodeId });
    }
    if (filters?.reviewerNodeId) {
      query.andWhere('review.reviewerNodeId = :reviewerNodeId', { reviewerNodeId: filters.reviewerNodeId });
    }
    if (filters?.minRating) {
      query.andWhere('review.rating >= :minRating', { minRating: filters.minRating });
    }

    const total = await query.getCount();
    const reviews = await query
      .orderBy('review.createdAt', 'DESC')
      .skip(filters?.offset || 0)
      .take(filters?.limit || 50)
      .getMany();

    return { reviews, total };
  }

  // ==================== CONSORTIUMS ====================

  async createConsortium(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      purpose: string;
      industry?: string;
      governanceModel: BNConsortiumEntity['governanceModel'];
      membershipRules: BNConsortiumEntity['membershipRules'];
      metadata?: Record<string, any>;
    },
  ): Promise<BNConsortiumEntity> {
    const organizerNode = await this.nodeRepo.findOneByOrFail({ organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    const consortium = this.consortiumRepo.create({
      organizerNodeId: organizerNode.id,
      name: data.name,
      description: data.description,
      purpose: data.purpose,
      industry: data.industry,
      governanceModel: data.governanceModel,
      membershipRules: data.membershipRules,
      status: 'forming',
      metadata: data.metadata,
      createdBy: userId,
    });

    const saved = await this.consortiumRepo.save(consortium);

    // Add organizer as member
    const member = this.consortiumMemberRepo.create({
      consortiumId: saved.id,
      nodeId: organizerNode.id,
      role: 'organizer',
      votingWeight: 1,
      status: 'active',
    });
    await this.consortiumMemberRepo.save(member);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'bn.consortium.create',
      entityType: 'bn_consortium',
      entityId: saved.id,
    });

    return saved;
  }

  async joinConsortium(
    organizationId: string,
    userId: string,
    consortiumId: string,
    role: string = 'member',
  ): Promise<BNConsortiumMemberEntity> {
    const consortium = await this.consortiumRepo.findOneByOrFail({ id: consortiumId });
    const node = await this.nodeRepo.findOneByOrFail({ organizationId });

    if (consortium.status !== 'forming' && consortium.status !== 'active') {
      throw new BadRequestException('Consortium not accepting new members');
    }

    const existing = await this.consortiumMemberRepo.findOne({
      where: { consortiumId, nodeId: node.id },
    });
    if (existing) {
      throw new BadRequestException('Already a member');
    }

    // Check eligibility
    if (consortium.membershipRules.eligibilityCriteria) {
      // Would validate against criteria
    }

    const member = this.consortiumMemberRepo.create({
      consortiumId,
      nodeId: node.id,
      role,
      votingWeight: 1,
      status: consortium.membershipRules.approvalProcess === 'automatic' ? 'active' : 'pending',
    });

    const saved = await this.consortiumMemberRepo.save(member);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'bn.consortium.join',
      entityType: 'bn_consortium_member',
      entityId: saved.id,
    });

    return saved;
  }

  // ==================== ANALYTICS ====================

  async getNetworkAnalytics(
    organizationId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<BNNetworkAnalyticsEntity[]> {
    return this.analyticsRepo.find({
      where: { organizationId, date: Between(startDate.toISOString(), endDate.toISOString()) as unknown as string },
      order: { date: 'ASC' },
    });
  }

  async getNetworkOverview(organizationId: string): Promise<{
    node: BNNetworkNodeEntity;
    connections: { total: number; active: number; pending: number; byType: Record<string, number> };
    groupBuys: { organized: number; participated: number; committed: number };
    discovery: { requestsSent: number; matchesReceived: number; responsesSent: number };
    reputation: { score: number; reviewCount: number; avgRating: number };
    transactions: { totalVolume: number; transactionCount: number };
  }> {
    const node = await this.nodeRepo.findOneByOrFail({ organizationId });

    const connections = await this.getConnections(organizationId);
    const groupBuys = await this.getGroupBuys(organizationId);
    const discovery = await this.getDiscoveryRequests(organizationId);
    const reviews = await this.getReviews(organizationId);

    const activeConnections = connections.connections.filter(c => c.status === ConnectionStatus.ACTIVE).length;
    const pendingConnections = connections.connections.filter(c => c.status === ConnectionStatus.PENDING).length;
    const byType = connections.connections.reduce((acc, c) => {
      acc[c.connectionType] = (acc[c.connectionType] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const participatedGroupBuys = groupBuys.groupBuys.filter(gb => 
      gb.organizerNodeId !== node.id
    ).length;
    const committedGroupBuys = groupBuys.groupBuys.filter(gb => gb.status === GroupBuyingStatus.COMMITTED).length;

    const avgRating = reviews.reviews.length > 0
      ? reviews.reviews.reduce((sum, r) => sum + Number(r.rating), 0) / reviews.reviews.length
      : 0;

    return {
      node,
      connections: {
        total: connections.total,
        active: activeConnections,
        pending: pendingConnections,
        byType,
      },
      groupBuys: {
        organized: groupBuys.groupBuys.filter(gb => gb.organizerNodeId === node.id).length,
        participated: participatedGroupBuys,
        committed: committedGroupBuys,
      },
      discovery: {
        requestsSent: discovery.total,
        matchesReceived: discovery.requests.reduce((sum, r) => sum + r.matchesCount, 0),
        responsesSent: 0, // Would query responses where responder is this node
      },
      reputation: {
        score: node.reputationScore,
        reviewCount: reviews.total,
        avgRating,
      },
      transactions: {
        totalVolume: 0,
        transactionCount: 0,
      },
    };
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async updateDailyAnalytics(): Promise<void> {
    const nodes = await this.nodeRepo.find({ where: { status: In([NetworkNodeStatus.VERIFIED, NetworkNodeStatus.ACTIVE]) } });

    for (const node of nodes) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      yesterday.setHours(0, 0, 0, 0);

      const connections = await this.connectionRepo.count({
        where: [
          { sourceNodeId: node.id, status: ConnectionStatus.ACTIVE },
          { targetNodeId: node.id, status: ConnectionStatus.ACTIVE },
        ],
      });

      const newConnections = await this.connectionRepo.count({
        where: [
          { sourceNodeId: node.id, createdAt: MoreThanOrEqual(yesterday) },
          { targetNodeId: node.id, createdAt: MoreThanOrEqual(yesterday) },
        ],
      });

      const groupBuysParticipated = await this.groupBuyParticipantRepo.count({
        where: { nodeId: node.id, joinedAt: MoreThanOrEqual(yesterday) },
      });

      const groupBuysOrganized = await this.groupBuyRepo.count({
        where: { organizerNodeId: node.id, createdAt: MoreThanOrEqual(yesterday) },
      });

      const reviews = await this.reviewRepo.find({ where: { revieweeNodeId: node.id, isPublic: true } });
      const avgReputation = reviews.length > 0 
        ? reviews.reduce((sum, r) => sum + Number(r.rating), 0) / reviews.length 
        : 0;

      await this.analyticsRepo.upsert({
        organizationId: node.organizationId,
        date: yesterday.toISOString().split('T')[0],
        connectionsCount: connections,
        activeConnections: connections,
        groupBuysJoined: groupBuysParticipated,
        discoveryRequests: 0,
        discoveryResponses: 0,
      }, ['organizationId', 'date']);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async processExpiredInvitations(): Promise<void> {
    const expired = await this.invitationRepo.find({
      where: { status: InvitationStatus.PENDING, expiresAt: LessThan(new Date()) },
    });

    for (const invitation of expired) {
      invitation.status = InvitationStatus.EXPIRED;
      await this.invitationRepo.save(invitation);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_9AM)
  async checkGroupBuyDeadlines(): Promise<void> {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(23, 59, 59, 999);

    const endingSoon = await this.groupBuyRepo.find({
      where: { status: GroupBuyingStatus.OPEN, deadline: LessThan(tomorrow) },
      relations: ['organizerNode'],
    });

    for (const groupBuy of endingSoon) {
      await this.notificationService.sendNotification({
        organization_id: groupBuy.organizationId,
        type: 'bn_group_buy_deadline_approaching',
        title: `Group Buy Deadline Approaching: ${groupBuy.title}`,
        message: `Group buy "${groupBuy.title}" deadline is in 24 hours`,
        priority: 'high',
        resource_type: 'bn_group_buying',
        resource_id: groupBuy.id,
      });
    }
  }
}
