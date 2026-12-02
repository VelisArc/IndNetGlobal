import {
  Injectable,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import {
  SupplyChainNode,
  NodeType,
  NodeStatus,
} from '../entities/supply-chain-node.entity';
import {
  SupplyChainEdge,
  EdgeType,
  EdgeStatus,
} from '../entities/supply-chain-edge.entity';
import {
  SupplyChainEvent,
  EventType,
  EventPriority,
} from '../entities/supply-chain-event.entity';
import {
  SupplyChainOrchestration,
  OrchestrationStatus,
} from '../entities/supply-chain-orchestration.entity';
import {
  CreateSupplyChainNodeDto,
  CreateSupplyChainEdgeDto,
  CreateSupplyChainOrchestrationDto,
  CreateSupplyChainEventDto,
} from '../dto';

@Injectable()
export class SupplyChainOrchestrationService {
  constructor(
    @InjectRepository(SupplyChainNode)
    private readonly nodeRepository: Repository<SupplyChainNode>,
    @InjectRepository(SupplyChainEdge)
    private readonly edgeRepository: Repository<SupplyChainEdge>,
    @InjectRepository(SupplyChainEvent)
    private readonly eventRepository: Repository<SupplyChainEvent>,
    @InjectRepository(SupplyChainOrchestration)
    private readonly orchestrationRepository: Repository<SupplyChainOrchestration>,
  ) {}

  // ==================== NODE MANAGEMENT ====================

  async createNode(
    organizationId: string,
    createNodeDto: CreateSupplyChainNodeDto,
    userId: string,
  ): Promise<SupplyChainNode> {
    try {
      const node = this.nodeRepository.create({
        ...createNodeDto,
        organizationId,
        createdById: userId,
        nodeId: await this.generateNodeId(organizationId, createNodeDto.nodeType),
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      return await this.nodeRepository.save(node);
    } catch (error) {
      throw new InternalServerErrorException(`Failed to create node: ${error.message}`);
    }
  }

  async generateNodeId(organizationId: string, nodeType: NodeType): Promise<string> {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    const typePrefix = nodeType.substring(0, 3).toUpperCase();
    return `${typePrefix}-${timestamp}-${random}`;
  }

  async findNodes(
    organizationId: string,
    filters: {
      nodeType?: NodeType;
      status?: NodeStatus;
      tierLevel?: number;
      riskLevel?: string;
      search?: string;
      parentId?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: SupplyChainNode[]; total: number }> {
    const query = this.nodeRepository
      .createQueryBuilder('node')
      .where('node.organizationId = :organizationId', { organizationId });

    if (filters.nodeType) {
      query.andWhere('node.nodeType = :nodeType', { nodeType: filters.nodeType });
    }
    if (filters.status) {
      query.andWhere('node.status = :status', { status: filters.status });
    }
    if (filters.tierLevel) {
      query.andWhere('node.tierLevel = :tierLevel', { tierLevel: filters.tierLevel });
    }
    if (filters.riskLevel) {
      query.andWhere('node.riskLevel = :riskLevel', { riskLevel: filters.riskLevel });
    }
    if (filters.search) {
      query.andWhere(
        '(node.nodeName ILIKE :search OR node.nodeId ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }
    if (filters.parentId) {
      query.andWhere('node.parentNodeId = :parentId', { parentId: filters.parentId });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit).orderBy('node.createdAt', 'DESC');

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findNodeById(
    organizationId: string,
    nodeId: string,
  ): Promise<SupplyChainNode> {
    const node = await this.nodeRepository.findOne({
      where: { id: nodeId, organizationId },
      relations: ['outgoingEdges', 'incomingEdges', 'events', 'visualizations'],
    });

    if (!node) {
      throw new NotFoundException(`Supply chain node not found with id: ${nodeId}`);
    }
    return node;
  }

  async findNodeByNodeId(
    organizationId: string,
    nodeId: string,
  ): Promise<SupplyChainNode> {
    const node = await this.nodeRepository.findOne({
      where: { nodeId, organizationId },
      relations: ['outgoingEdges', 'incomingEdges'],
    });

    if (!node) {
      throw new NotFoundException(`Supply chain node not found with nodeId: ${nodeId}`);
    }
    return node;
  }

  async updateNode(
    organizationId: string,
    nodeId: string,
    updateUserDto: Partial<CreateSupplyChainNodeDto>,
    userId: string,
  ): Promise<SupplyChainNode> {
    const node = await this.findNodeById(organizationId, nodeId);
    Object.assign(node, updateUserDto, { updatedAt: new Date(), updatedById: userId });
    return await this.nodeRepository.save(node);
  }

  async deleteNode(organizationId: string, nodeId: string): Promise<void> {
    const node = await this.findNodeById(organizationId, nodeId);

    // Check for dependent edges
    const edges = await this.edgeRepository.find({
      where: [{ fromNodeId: node.id }, { toNodeId: node.id }],
    });

    if (edges.length > 0) {
      throw new BadRequestException('Cannot delete node with active connections');
    }

    await this.nodeRepository.remove(node);
  }

  async getNodeHierarchy(
    organizationId: string,
    rootNodeId: string,
    maxDepth: number = 5,
  ): Promise<{ nodes: SupplyChainNode[]; edges: SupplyChainEdge[] }> {
    const rootNode = await this.findNodeById(organizationId, rootNodeId);

    const nodes: SupplyChainNode[] = [rootNode];
    const edges: SupplyChainEdge[] = [];
    const visitedNodes = new Set<string>();
    const queue: { node: SupplyChainNode; depth: number }[] = [{ node: rootNode, depth: 0 }];

    while (queue.length > 0) {
      const { node: currentNode, depth } = queue.shift()!;

      if (visitedNodes.has(currentNode.id) || depth >= maxDepth) continue;
      visitedNodes.add(currentNode.id);

      // Get outgoing edges
      const outgoingEdges = await this.edgeRepository.find({
        where: { fromNodeId: currentNode.id, organizationId },
      });

      edges.push(...outgoingEdges);

      for (const edge of outgoingEdges) {
        const nextNode = await this.nodeRepository.findOne({
          where: { id: edge.toNodeId, organizationId },
        });

        if (nextNode && !visitedNodes.has(nextNode.id)) {
          nodes.push(nextNode);
          queue.push({ node: nextNode, depth: depth + 1 });
        }
      }
    }

    return { nodes, edges };
  }

  // ==================== EDGE MANAGEMENT ====================

  async createEdge(
    organizationId: string,
    createEdgeDto: CreateSupplyChainEdgeDto,
    userId: string,
  ): Promise<SupplyChainEdge> {
    // Verify nodes exist
    const fromNode = await this.nodeRepository.findOne({
      where: { id: createEdgeDto.fromNodeId, organizationId },
    });
    if (!fromNode) {
      throw new NotFoundException('From node not found');
    }

    const toNode = await this.nodeRepository.findOne({
      where: { id: createEdgeDto.toNodeId, organizationId },
    });
    if (!toNode) {
      throw new NotFoundException('To node not found');
    }

    try {
      const edge = this.edgeRepository.create({
        ...createEdgeDto,
        organizationId,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      return await this.edgeRepository.save(edge);
    } catch (error) {
      throw new InternalServerErrorException(`Failed to create edge: ${error.message}`);
    }
  }

  async findEdges(
    organizationId: string,
    filters: {
      fromNodeId?: string;
      toNodeId?: string;
      edgeType?: EdgeType;
      status?: EdgeStatus;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: SupplyChainEdge[]; total: number }> {
    const query = this.edgeRepository
      .createQueryBuilder('edge')
      .where('edge.organizationId = :organizationId', { organizationId });

    if (filters.fromNodeId) {
      query.andWhere('edge.fromNodeId = :fromNodeId', { fromNodeId: filters.fromNodeId });
    }
    if (filters.toNodeId) {
      query.andWhere('edge.toNodeId = :toNodeId', { toNodeId: filters.toNodeId });
    }
    if (filters.edgeType) {
      query.andWhere('edge.edgeType = :edgeType', { edgeType: filters.edgeType });
    }
    if (filters.status) {
      query.andWhere('edge.status = :status', { status: filters.status });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit).orderBy('edge.createdAt', 'DESC');

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findEdgeById(
    organizationId: string,
    edgeId: string,
  ): Promise<SupplyChainEdge> {
    const edge = await this.edgeRepository.findOne({
      where: { id: edgeId, organizationId },
      relations: ['fromNode', 'toNode'],
    });

    if (!edge) {
      throw new NotFoundException(`Supply chain edge not found with id: ${edgeId}`);
    }
    return edge;
  }

  async updateEdge(
    organizationId: string,
    edgeId: string,
    updateEdgeDto: Partial<CreateSupplyChainEdgeDto>,
  ): Promise<SupplyChainEdge> {
    const edge = await this.findEdgeById(organizationId, edgeId);
    Object.assign(edge, updateEdgeDto, { updatedAt: new Date() });
    return await this.edgeRepository.save(edge);
  }

  async deleteEdge(organizationId: string, edgeId: string): Promise<void> {
    const edge = await this.findEdgeById(organizationId, edgeId);
    await this.edgeRepository.remove(edge);
  }

  // ==================== EVENT MANAGEMENT ====================

  async createEvent(
    organizationId: string,
    createEventDto: CreateSupplyChainEventDto,
    userId: string,
  ): Promise<SupplyChainEvent> {
    // Verify source node exists
    const sourceNode = await this.nodeRepository.findOne({
      where: { id: createEventDto.sourceNodeId, organizationId },
    });
    if (!sourceNode) {
      throw new NotFoundException('Source node not found');
    }

    try {
      const event = this.eventRepository.create({
        ...createEventDto,
        organizationId,
        priority: createEventDto.priority || EventPriority.MEDIUM,
        status: 'open',
        createdAt: new Date(),
        updatedAt: new Date(),
        createdById: userId,
      });
      return await this.eventRepository.save(event);
    } catch (error) {
      throw new InternalServerErrorException(`Failed to create event: ${error.message}`);
    }
  }

  async findEvents(
    organizationId: string,
    filters: {
      eventType?: EventType;
      priority?: EventPriority;
      status?: string;
      sourceNodeId?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: SupplyChainEvent[]; total: number }> {
    const query = this.eventRepository
      .createQueryBuilder('event')
      .where('event.organizationId = :organizationId', { organizationId });

    if (filters.eventType) {
      query.andWhere('event.eventType = :eventType', { eventType: filters.eventType });
    }
    if (filters.priority) {
      query.andWhere('event.priority = :priority', { priority: filters.priority });
    }
    if (filters.status) {
      query.andWhere('event.status = :status', { status: filters.status });
    }
    if (filters.sourceNodeId) {
      query.andWhere('event.sourceNodeId = :sourceNodeId', { sourceNodeId: filters.sourceNodeId });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit).orderBy('event.createdAt', 'DESC');

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findEventById(
    organizationId: string,
    eventId: string,
  ): Promise<SupplyChainEvent> {
    const event = await this.eventRepository.findOne({
      where: { id: eventId, organizationId },
      relations: ['sourceNode', 'relatedNode'],
    });

    if (!event) {
      throw new NotFoundException(`Supply chain event not found with id: ${eventId}`);
    }
    return event;
  }

  async acknowledgeEvent(
    organizationId: string,
    eventId: string,
    userId: string,
  ): Promise<SupplyChainEvent> {
    const event = await this.findEventById(organizationId, eventId);
    event.status = 'acknowledged';
    event.acknowledgedBy = userId;
    event.acknowledgedAt = new Date();
    return await this.eventRepository.save(event);
  }

  async resolveEvent(
    organizationId: string,
    eventId: string,
    userId: string,
    resolutionNotes: string,
  ): Promise<SupplyChainEvent> {
    const event = await this.findEventById(organizationId, eventId);
    event.status = 'resolved';
    event.resolvedBy = userId;
    event.resolvedAt = new Date();
    event.resolutionNotes = resolutionNotes;
    return await this.eventRepository.save(event);
  }

  // ==================== ORCHESTRATION MANAGEMENT ====================

  async createOrchestration(
    organizationId: string,
    createOrchestrationDto: CreateSupplyChainOrchestrationDto,
    userId: string,
  ): Promise<SupplyChainOrchestration> {
    try {
      const orchestration = this.orchestrationRepository.create({
        ...createOrchestrationDto,
        organizationId,
        startedBy: userId,
        status: OrchestrationStatus.DRAFT,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      return await this.orchestrationRepository.save(orchestration);
    } catch (error) {
      throw new InternalServerErrorException(`Failed to create orchestration: ${error.message}`);
    }
  }

  async findOrchestrations(
    organizationId: string,
    filters: {
      status?: OrchestrationStatus;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: SupplyChainOrchestration[]; total: number }> {
    const query = this.orchestrationRepository
      .createQueryBuilder('orchestration')
      .where('orchestration.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('orchestration.status = :status', { status: filters.status });
    }
    if (filters.search) {
      query.andWhere(
        '(orchestration.name ILIKE :search OR orchestration.description ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit).orderBy('orchestration.createdAt', 'DESC');

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findOrchestrationById(
    organizationId: string,
    orchestrationId: string,
  ): Promise<SupplyChainOrchestration> {
    const orchestration = await this.orchestrationRepository.findOne({
      where: { id: orchestrationId, organizationId },
    });

    if (!orchestration) {
      throw new NotFoundException(`Orchestration not found with id: ${orchestrationId}`);
    }
    return orchestration;
  }

  async startOrchestration(
    organizationId: string,
    orchestrationId: string,
    userId: string,
  ): Promise<SupplyChainOrchestration> {
    const orchestration = await this.findOrchestrationById(organizationId, orchestrationId);

    if (orchestration.status !== OrchestrationStatus.DRAFT) {
      throw new BadRequestException('Only draft orchestrations can be started');
    }

    orchestration.status = OrchestrationStatus.ACTIVE;
    orchestration.startedBy = userId;
    orchestration.lastRunAt = new Date();
    return await this.orchestrationRepository.save(orchestration);
  }

  async stopOrchestration(
    organizationId: string,
    orchestrationId: string,
    userId: string,
    reason?: string,
  ): Promise<SupplyChainOrchestration> {
    const orchestration = await this.findOrchestrationById(organizationId, orchestrationId);

    if (orchestration.status === OrchestrationStatus.STOPPED) {
      throw new BadRequestException('Orchestration is already stopped');
    }

    orchestration.status = OrchestrationStatus.STOPPED;
    orchestration.stoppedBy = userId;
    orchestration.failureReason = reason;
    return await this.orchestrationRepository.save(orchestration);
  }

  async pauseOrchestration(
    organizationId: string,
    orchestrationId: string,
  ): Promise<SupplyChainOrchestration> {
    const orchestration = await this.findOrchestrationById(organizationId, orchestrationId);

    if (orchestration.status === OrchestrationStatus.PAUSED) {
      throw new BadRequestException('Orchestration is already paused');
    }

    orchestration.status = OrchestrationStatus.PAUSED;
    return await this.orchestrationRepository.save(orchestration);
  }

  async completeOrchestration(
    organizationId: string,
    orchestrationId: string,
  ): Promise<SupplyChainOrchestration> {
    const orchestration = await this.findOrchestrationById(organizationId, orchestrationId);
    orchestration.status = OrchestrationStatus.COMPLETED;
    orchestration.completedAt = new Date();
    return await this.orchestrationRepository.save(orchestration);
  }

  async failOrchestration(
    organizationId: string,
    orchestrationId: string,
    reason: string,
  ): Promise<SupplyChainOrchestration> {
    const orchestration = await this.findOrchestrationById(organizationId, orchestrationId);
    orchestration.status = OrchestrationStatus.FAILED;
    orchestration.failureReason = reason;
    return await this.orchestrationRepository.save(orchestration);
  }
}