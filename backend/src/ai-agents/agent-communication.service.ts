import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan } from 'typeorm';
import { AgentMessage, MessageType, MessagePriority } from './entities/agent-message.entity';
import { Agent } from './entities/agent.entity';
import { AgentCommunicationGateway } from './agent-communication.gateway';
import { AgentConversationEntity } from './entities/agent-conversation.entity';

export interface SendMessageParams {
  fromAgentId: string;
  toAgentId: string;
  type: MessageType;
  priority?: MessagePriority;
  payload: any;
  conversationId?: string;
  headers?: Record<string, string>;
  requiresAck?: boolean;
  ttl?: number;
  routing?: RoutingInfo;
  security?: SecurityInfo;
}

export interface RoutingInfo {
  route: string[];
  currentHop: number;
  maxHops: number;
  deliveryMode: 'direct' | 'broadcast' | 'multicast' | 'anycast' | 'geocast';
  fallbackRoutes: string[];
  timeout: number;
  retryPolicy: RetryPolicy;
}

export interface RetryPolicy {
  maxAttempts: number;
  backoffMs: number;
  backoffMultiplier: number;
  maxBackoffMs: number;
  retryableErrors: string[];
}

export interface SecurityInfo {
  encrypted: boolean;
  encryptionAlgorithm?: string;
  keyId?: string;
  signature?: string;
  signatureAlgorithm?: string;
  integrityCheck?: string;
  accessControl: AccessControl;
}

export interface AccessControl {
  readableBy: string[];
  writableBy: string[];
  adminOnly: boolean;
  classification: 'public' | 'internal' | 'confidential' | 'restricted' | 'top_secret';
  compartments: string[];
}

export interface BroadcastMessageParams {
  fromAgentId: string;
  agentIds: string[];
  type: MessageType;
    payload: any;
  priority?: MessagePriority;
  conversationId?: string;
}

export interface ConversationCreateParams {
  participantIds: string[];
  subject?: string;
  initialMessage?: any;
  type?: 'direct' | 'group' | 'channel' | 'thread';
  metadata?: Record<string, any>;
}

export interface Conversation {
  id: string;
  type: 'direct' | 'group' | 'channel' | 'thread';
  participantIds: string[];
  subject?: string;
  createdAt: Date;
  updatedAt: Date;
  lastMessageAt?: Date;
  metadata: Record<string, any>;
}

export interface MessageDeliveryReceipt {
  messageId: string;
  status: 'sent' | 'delivered' | 'read' | 'failed' | 'acknowledged';
  timestamp: Date;
  recipientId: string;
  error?: string;
}

@Injectable()
export class AgentCommunicationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AgentCommunicationService.name);
  private conversations: Map<string, Conversation> = new Map();
  private conversationIndex: Map<string, string> = new Map();
  private messageQueue: Map<string, any[]> = new Map();
  private queueInterval: NodeJS.Timeout;
  private deliveryReceipts: Map<string, MessageDeliveryReceipt[]> = new Map();
  private pendingAcks: Map<string, NodeJS.Timeout> = new Map();
  private messageHandlers: Map<MessageType, (message: any) => Promise<any>> = new Map();

  constructor(
    @InjectRepository(AgentMessage)
    private readonly messageRepository: Repository<AgentMessage>,
    @InjectRepository(Agent)
    private readonly agentRepository: Repository<any>,
    @InjectRepository(AgentConversationEntity)
    private readonly conversationRepository: Repository<AgentConversationEntity>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly gateway: AgentCommunicationGateway,
  ) {}

  async onModuleInit() {
    const conversations = await this.conversationRepository.find();
    for (const conversation of conversations) {
      const hydrated: Conversation = {
        id: conversation.id,
        type: conversation.type,
        participantIds: conversation.participantIds || [],
        subject: conversation.subject,
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt,
        lastMessageAt: conversation.lastMessageAt,
        metadata: conversation.metadata || {},
      };
      this.conversations.set(hydrated.id, hydrated);
      this.conversationIndex.set(this.conversationKey(hydrated.participantIds), hydrated.id);
    }
    this.registerDefaultHandlers();
    this.startQueueProcessor();
    this.logger.log('Agent Communication Service initialized');
  }

  async onModuleDestroy() {
    if (this.queueInterval) clearInterval(this.queueInterval);
    // Cleanup pending acknowledgments
    for (const [messageId, timeout] of this.pendingAcks) {
      clearTimeout(timeout);
    }
  }

  // ============ MESSAGE SENDING ============

  async sendMessage(params: SendMessageParams): Promise<any> {
    const { fromAgentId, toAgentId, type, priority = MessagePriority.NORMAL, payload, conversationId, headers = {}, requiresAck = false, ttl = 3600, routing, security } = params;

    // Verify agents exist
    const [fromAgent, toAgent] = await Promise.all([
      this.agentRepository.findOne({ where: { id: fromAgentId } }),
      this.agentRepository.findOne({ where: { id: toAgentId } }),
    ]);

    if (!fromAgent) throw new Error(`From agent ${fromAgentId} not found`);
    if (!toAgent) throw new Error(`To agent ${toAgentId} not found`);

    // Create message
    const message = this.messageRepository.create({
      id: randomUUID(),
      fromAgentId,
      toAgentId,
      conversationId,
      type,
      priority,
      payload,
      headers: {
        ...headers,
        'x-from-agent': fromAgentId,
        'x-to-agent': toAgentId,
        'x-priority': priority,
        'x-timestamp': new Date().toISOString(),
      },
      metadata: {
        schema: 'agent-message/v1',
        version: '1.0',
        encoding: 'json',
        compression: 'none',
        tags: [],
        labels: {},
      },
      routing: routing || {
        route: [toAgentId],
        currentHop: 0,
        maxHops: 10,
        deliveryMode: 'direct',
        fallbackRoutes: [],
        timeout: 30000,
        retryPolicy: {
          maxAttempts: 3,
          backoffMs: 1000,
          backoffMultiplier: 2,
          maxBackoffMs: 10000,
          retryableErrors: ['timeout', 'network_error', 'temporary_failure'],
        },
      },
      security: security || {
        encrypted: false,
        accessControl: {
          readableBy: [fromAgentId, toAgentId],
          writableBy: [fromAgentId, toAgentId],
          adminOnly: false,
          classification: 'internal',
          compartments: [],
        },
      },
      requiresAck,
      persistent: true,
      ttl,
    });

    const saved = await this.messageRepository.save(message);

    // Get or create conversation
    let conversationIdFinal = conversationId;
    if (!conversationIdFinal) {
      const conversation = await this.getOrCreateConversation([fromAgentId, toAgentId]);
      conversationIdFinal = conversation.id;
      await this.messageRepository.update(saved.id, { conversationId: conversationIdFinal });
    }

    // Deliver message
    await this.deliverMessage(saved);

    // Handle acknowledgment if required
    if (requiresAck) {
      this.setupAcknowledgmentTimeout(saved.id, toAgentId);
    }

    // Emit event
    this.eventEmitter.emit('message.sent', {
      messageId: saved.id,
      fromAgentId,
      toAgentId,
      type,
      conversationId: conversationIdFinal,
    });

    return saved;
  }

  async broadcast(params: BroadcastMessageParams): Promise<void> {
    const { fromAgentId, agentIds, type, payload, priority = MessagePriority.NORMAL, conversationId } = params;

    const promises = agentIds.map(toAgentId =>
      this.sendMessage({
        fromAgentId,
        toAgentId,
        type,
        priority,
        payload,
        conversationId,
      })
    );

    await Promise.allSettled(promises);
  }

  // ============ MESSAGE DELIVERY ============

  private async deliverMessage(message: any): Promise<void> {
    // Save to database
    await this.messageRepository.save(message);

    // Try WebSocket delivery first (for real-time)
    const deliveredViaWS = await this.gateway.deliverToAgent(message.toAgentId, message);

    // If WebSocket delivery failed, queue for later delivery
    if (!deliveredViaWS) {
      this.queueMessage(message);
    }

    // Update message status
    await this.messageRepository.update(message.id, {
      deliveredAt: new Date(),
    });
  }

  private queueMessage(message: any): void {
    if (!this.messageQueue.has(message.toAgentId)) {
      this.messageQueue.set(message.toAgentId, []);
    }
    this.messageQueue.get(message.toAgentId)!.push(message);
  }

  private setupAcknowledgmentTimeout(messageId: string, toAgentId: string): void {
    const timeout = setTimeout(async () => {
      // Check if acknowledged
      const message = await this.messageRepository.findOne({ where: { id: messageId } });
      if (message && !message.acknowledgedAt) {
        // Retry delivery
        await this.retryDelivery(message.id);
      }
      this.pendingAcks.delete(messageId);
    }, 30000); // 30 seconds timeout

    this.pendingAcks.set(messageId, timeout);
  }

  async acknowledgeMessage(messageId: string, agentId: string): Promise<void> {
    const message = await this.messageRepository.findOne({ where: { id: messageId } });
    if (!message) throw new Error('Message not found');

    if (message.toAgentId !== agentId) {
      throw new Error('Unauthorized to acknowledge this message');
    }

    message.acknowledgedAt = new Date();
    message.requiresAck = false;
    await this.messageRepository.save(message);

    // Clear timeout
    const timeout = this.pendingAcks.get(messageId);
    if (timeout) {
      clearTimeout(timeout);
      this.pendingAcks.delete(messageId);
    }

    // Send receipt
    await this.sendDeliveryReceipt(message.id, agentId, 'acknowledged');
  }

  async sendDeliveryReceipt(messageId: string, recipientId: string, status: 'sent' | 'delivered' | 'read' | 'acknowledged' | 'failed'): Promise<void> {
    const receipt: MessageDeliveryReceipt = {
      messageId,
      status,
      timestamp: new Date(),
      recipientId,
    };

    const receipts = this.deliveryReceipts.get(messageId) || [];
    receipts.push(receipt);
    this.deliveryReceipts.set(messageId, receipts);

    // Send receipt to sender
    const message = await this.messageRepository.findOne({ where: { id: messageId } });
    if (message) {
      await this.sendMessage({
        fromAgentId: message.toAgentId,
        toAgentId: message.fromAgentId,
        type: MessageType.RESPONSE_ACK,
        payload: receipt,
        priority: MessagePriority.HIGH,
        headers: {
          'x-original-message-id': messageId,
        },
      });
    }
  }

  // ============ CONVERSATION MANAGEMENT ============

  async getOrCreateConversation(participantIds: string[]): Promise<Conversation> {
    // Sort participant IDs for consistent lookup
    const sortedIds = [...new Set(participantIds)].sort();
    const conversationKey = this.conversationKey(sortedIds);

    const existingId = this.conversationIndex.get(conversationKey);
    const existingConversation = existingId ? this.conversations.get(existingId) : undefined;
    if (existingConversation) return existingConversation;

    const conversation: Conversation = {
      id: randomUUID(),
      type: participantIds.length === 2 ? 'direct' : 'group',
      participantIds: sortedIds,
      createdAt: new Date(),
      updatedAt: new Date(),
      metadata: {},
    };

    await this.conversationRepository.save(this.conversationRepository.create(conversation));
    this.conversations.set(conversation.id, conversation);
    this.conversationIndex.set(conversationKey, conversation.id);
    return conversation;
  }

  async createConversation(params: ConversationCreateParams): Promise<Conversation> {
    const sortedIds = [...new Set(params.participantIds)].sort();
    const conversation: Conversation = {
      id: randomUUID(),
      type: params.type || (params.participantIds.length === 2 ? 'direct' : 'group'),
      participantIds: sortedIds,
      subject: params.subject,
      createdAt: new Date(),
      updatedAt: new Date(),
      metadata: params.metadata || {},
    };

    await this.conversationRepository.save(this.conversationRepository.create(conversation));
    this.conversations.set(conversation.id, conversation);
    this.conversationIndex.set(this.conversationKey(sortedIds), conversation.id);

    this.eventEmitter.emit('conversation.created', { conversationId: conversation.id });
    return conversation;
  }

  async getConversation(conversationId: string): Promise<Conversation | null> {
    return this.conversations.get(conversationId) || null;
  }

  async getConversations(agentId: string): Promise<Conversation[]> {
    return Array.from(this.conversations.values()).filter(c => c.participantIds.includes(agentId));
  }

  private conversationKey(participantIds: string[]): string {
    return [...new Set(participantIds)].sort().join(',');
  }

  async getConversationMessages(conversationId: string, limit: number = 50, before?: Date): Promise<any[]> {
    const query = this.messageRepository.createQueryBuilder('m')
      .where('m.conversationId = :conversationId', { conversationId });

    if (before) {
      query.andWhere('m.timestamp < :before', { before });
    }

    query.orderBy('m.timestamp', 'DESC').limit(limit);

    return query.getMany();
  }

  // ============ MESSAGE QUEUE PROCESSING ============

  private startQueueProcessor(): void {
    this.queueInterval = setInterval(() => {
      this.processQueue();
    }, 1000);
  }

  private async processQueue(): Promise<void> {
    for (const [agentId, queue] of this.messageQueue) {
      if (queue.length === 0) continue;

      const message = queue.shift();
      if (message) {
        try {
          await this.deliverMessage(message);
        } catch (error) {
          this.logger.error(`Failed to deliver queued message to ${agentId}: ${error.message}`);
          // Re-queue with backoff
          setTimeout(() => this.queueMessage(message), 5000);
        }
      }
    }
  }

  // ============ MESSAGE HANDLERS ============

  private registerDefaultHandlers(): void {
    this.messageHandlers.set(MessageType.COMMAND, this.handleCommand.bind(this));
    this.messageHandlers.set(MessageType.QUERY, this.handleQuery.bind(this));
    this.messageHandlers.set(MessageType.REQUEST, this.handleRequest.bind(this));
    this.messageHandlers.set(MessageType.EVENT, this.handleEvent.bind(this));
    this.messageHandlers.set(MessageType.NOTIFICATION, this.handleNotification.bind(this));
    this.messageHandlers.set(MessageType.ALERT, this.handleAlert.bind(this));
  }

  private async handleCommand(message: any): Promise<any> {
    // Handle command messages
    return { processed: true };
  }

  private async handleQuery(message: any): Promise<any> {
    // Handle query messages
    return { processed: true };
  }

  private async handleRequest(message: any): Promise<any> {
    // Handle request messages
    return { processed: true };
  }

  private async handleEvent(message: any): Promise<any> {
    // Handle event messages
    this.eventEmitter.emit(`agent.event.${message.payload.eventType}`, message.payload);
    return { processed: true };
  }

  private async handleNotification(message: any): Promise<any> {
    // Handle notification messages
    return { processed: true };
  }

  private async handleAlert(message: any): Promise<any> {
    // Handle alert messages
    return { processed: true };
  }

  // ============ RETRY LOGIC ============

  private async retryDelivery(messageId: string): Promise<void> {
    const message = await this.messageRepository.findOne({ where: { id: messageId } });
    if (!message) return;

    // Check retry count
    const retryCount = Number(message.headers?.['x-retry-count'] || 0) + 1;
    if (retryCount > 3) {
      this.logger.warn(`Max retries exceeded for message ${messageId}`);
      message.headers = { ...message.headers, 'x-delivery-status': 'failed' };
      await this.messageRepository.save(message);
      return;
    }

    // Update retry count
    message.headers = {
      ...message.headers,
      'x-retry-count': String(retryCount),
    };

    // Re-queue with exponential backoff
    setTimeout(() => {
      this.queueMessage(message);
    }, Math.min(1000 * Math.pow(2, retryCount), 30000));
  }

  // ============ MESSAGE HISTORY ============

  async getMessageHistory(params: {
    agentId?: string;
    conversationId?: string;
    fromAgentId?: string;
    toAgentId?: string;
    type?: string;
    fromDate?: Date;
    toDate?: Date;
    limit?: number;
    offset?: number;
  }): Promise<any[]> {
    const query = this.messageRepository.createQueryBuilder('m');

    if (params.agentId) {
      query.where('(m.fromAgentId = :agentId OR m.toAgentId = :agentId)', { agentId: params.agentId });
    }
    if (params.conversationId) {
      query.andWhere('m.conversationId = :conversationId', { conversationId: params.conversationId });
    }
    if (params.fromAgentId) {
      query.andWhere('m.fromAgentId = :fromAgentId', { fromAgentId: params.fromAgentId });
    }
    if (params.toAgentId) {
      query.andWhere('m.toAgentId = :toAgentId', { toAgentId: params.toAgentId });
    }
    if (params.type) {
      query.andWhere('m.type = :type', { type: params.type });
    }
    if (params.fromDate) {
      query.andWhere('m.timestamp >= :fromDate', { fromDate: params.fromDate });
    }
    if (params.toDate) {
      query.andWhere('m.timestamp <= :toDate', { toDate: params.toDate });
    }

    query.orderBy('m.timestamp', 'DESC');
    if (params.limit) query.limit(params.limit);
    if (params.offset) query.offset(params.offset);

    return query.getMany();
  }

  async getDeliveryReceipts(messageId: string): Promise<any[]> {
    return this.deliveryReceipts.get(messageId) || [];
  }

  // ============ CONVERSATION MANAGEMENT ============

  async updateConversation(conversationId: string, updates: Partial<Conversation>): Promise<Conversation> {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) throw new Error('Conversation not found');

    Object.assign(conversation, updates, { updatedAt: new Date() });
    this.conversations.set(conversationId, conversation);
    return conversation;
  }

  async addConversationParticipant(conversationId: string, agentId: string): Promise<Conversation> {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) throw new Error('Conversation not found');

    if (!conversation.participantIds.includes(agentId)) {
      conversation.participantIds.push(agentId);
      conversation.updatedAt = new Date();
      this.conversations.set(conversationId, conversation);
    }
    return conversation;
  }

  async removeConversationParticipant(conversationId: string, agentId: string): Promise<Conversation> {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) throw new Error('Conversation not found');

    conversation.participantIds = conversation.participantIds.filter(id => id !== agentId);
    conversation.updatedAt = new Date();
    this.conversations.set(conversationId, conversation);
    return conversation;
  }

  async deleteConversation(conversationId: string): Promise<void> {
    this.conversations.delete(conversationId);
    // Also delete messages? Optional based on requirements
  }

  // ============ MESSAGE SEARCH ============

  async searchMessages(params: {
    agentId?: string;
    query: string;
    type?: string;
    fromDate?: Date;
    toDate?: Date;
    limit?: number;
    offset?: number;
  }): Promise<any[]> {
    const query = this.messageRepository.createQueryBuilder('m');

    if (params.agentId) {
      query.where('(m.fromAgentId = :agentId OR m.toAgentId = :agentId)', { agentId: params.agentId });
    }

    if (params.query) {
      query.andWhere('m.payload::text ILIKE :query', { query: `%${params.query}%` });
    }

    if (params.type) {
      query.andWhere('m.type = :type', { type: params.type });
    }

    if (params.fromDate) {
      query.andWhere('m.timestamp >= :fromDate', { fromDate: params.fromDate });
    }

    if (params.toDate) {
      query.andWhere('m.timestamp <= :toDate', { toDate: params.toDate });
    }

    query.orderBy('m.timestamp', 'DESC');
    if (params.limit) query.limit(params.limit);
    if (params.offset) query.offset(params.offset);

    return query.getMany();
  }

  // ============ STATISTICS ============

  async getCommunicationStats(agentId?: string): Promise<{
    totalMessages: number;
    messagesByType: Record<string, number>;
    messagesByPriority: Record<string, number>;
    avgResponseTime: number;
    deliveryRate: number;
    activeConversations: number;
  }> {
    const query = this.messageRepository.createQueryBuilder('m');

    if (agentId) {
      query.where('m.fromAgentId = :agentId OR m.toAgentId = :agentId', { agentId });
    }

    const messages = await query.getMany();

    const messagesByType: Record<string, number> = {};
    const messagesByPriority: Record<string, number> = {};
    let totalResponseTime = 0;
    let responseCount = 0;
    let delivered = 0;

    for (const msg of messages) {
      messagesByType[msg.type] = (messagesByType[msg.type] || 0) + 1;
      messagesByPriority[msg.priority] = (messagesByPriority[msg.priority] || 0) + 1;

      if (msg.deliveredAt) {
        delivered++;
        if (msg.acknowledgedAt) {
          totalResponseTime += msg.acknowledgedAt.getTime() - msg.deliveredAt.getTime();
          responseCount++;
        }
      }
    }

    return {
      totalMessages: messages.length,
      messagesByType,
      messagesByPriority,
      avgResponseTime: responseCount > 0 ? totalResponseTime / responseCount : 0,
      deliveryRate: messages.length > 0 ? delivered / messages.length : 1,
      activeConversations: this.conversations.size,
    };
  }
}
