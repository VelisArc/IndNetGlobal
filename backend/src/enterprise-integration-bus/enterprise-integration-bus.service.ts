import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
  Scope,
  REQUEST,
  InternalContext,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { Request } from 'express';
import {
  IntegrationEndpoint,
  EndpointProtocol,
  EndpointAuthMethod,
  EndpointDirection,
} from './entities/integration-endpoint.entity';
import {
  IntegrationConnection,
  ConnectionStatus,
  ConnectionType,
} from './entities/integration-connection.entity';
import {
  IntegrationEvent,
  EventStatus,
} from './entities/integration-event.entity';
import {
  CreateIntegrationEndpointDto,
  UpdateIntegrationEndpointDto,
  TestConnectionDto,
  CreateIntegrationConnectionDto,
} from './dtos/integration-endpoint.dto';

@Injectable({ scope: Scope.REQUEST })
export class EnterpriseIntegrationBusService {
  private readonly logger = new Logger(EnterpriseIntegrationBusService.name);

  constructor(
    @InjectRepository(IntegrationEndpoint)
    private readonly endpointRepo: Repository<IntegrationEndpoint>,
    @InjectRepository(IntegrationConnection)
    private readonly connectionRepo: Repository<IntegrationConnection>,
    @InjectRepository(IntegrationEvent)
    private readonly eventRepo: Repository<IntegrationEvent>,
    @Inject(REQUEST) private readonly request: Request,
  ) {}

  // ==================== ENDPOINTS ====================

  async createEndpoint(
    organizationId: string,
    dto: CreateIntegrationEndpointDto,
    userId: string,
  ): Promise<IntegrationEndpoint> {
    // Validate unique endpoint name within organization
    const existing = await this.endpointRepo.findOne({
      where: {
        organization_id: organizationId,
        name: dto.name,
      },
    });
    if (existing) {
      throw new ConflictException('An endpoint with this name already exists');
    }

    const endpoint = this.endpointRepo.create({
      organization_id: organizationId,
      name: dto.name,
      description: dto.description || '',
      protocol: dto.protocol || EndpointProtocol.REST,
      direction: dto.direction || EndpointDirection.INCOMING,
      auth_method: dto.auth_method || EndpointAuthMethod.NONE,
      url: dto.url || '',
      auth_config: dto.auth_config,
      headers: dto.headers,
      query_params: dto.query_params,
      request_config: dto.request_config
        ? {
            ...dto.request_config,
            timeout_ms: dto.request_config.timeout_ms || 30000,
            retry_count: dto.request_config.retry_count || 3,
            retry_delay_ms: dto.request_config.retry_delay_ms || 1000,
            batch_size: dto.request_config.batch_size || 100,
            max_payload_size_kb: dto.request_config.max_payload_size_kb || 10240,
          }
        : {
            timeout_ms: 30000,
            retry_count: 3,
            retry_delay_ms: 1000,
            batch_size: 100,
            max_payload_size_kb: 10240,
          },
      response_config: dto.response_config || { format: 'json' },
      error_handling: dto.error_handling
        ? {
            on_error: dto.error_handling.on_error || 'retry',
            dead_letter_queue: dto.error_handling.dead_letter_queue,
            alert_emails: dto.error_handling.alert_emails || [],
            max_retries: dto.error_handling.max_retries || 5,
            retry_backoff_ms: dto.error_handling.retry_backoff_ms || 5000,
          }
        : {
            on_error: 'retry',
            max_retries: 5,
            retry_backoff_ms: 5000,
          },
      tags: dto.tags || [],
      auth_config: dto.auth_config,
      is_active: true,
      status: 'draft',
      supports_encryption: dto.supports_encryption || false,
      requires_acknowledgment: dto.requires_acknowledgment || false,
      metadata: dto.metadata,
      events: dto.events || [],
    });

    return await this.endpointRepo.save(endpoint);
  }

  async listEndpoints(
    organizationId: string,
    options: {
      protocol?: EndpointProtocol;
      auth_method?: EndpointAuthMethod;
      direction?: EndpointDirection;
      status?: string;
      tags?: string[];
      search?: string;
      active_only?: boolean;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{
    data: IntegrationEndpoint[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = options.page || 1;
    const limit = options.limit || 50;
    const skip = (page - 1) * limit;

    const qb = this.endpointRepo
      .createQueryBuilder('endpoint')
      .where('endpoint.organization_id = :orgId', { orgId: organizationId });

    if (options.protocol) {
      qb.andWhere('endpoint.protocol = :protocol', { protocol: options.protocol });
    }
    if (options.auth_method) {
      qb.andWhere('endpoint.auth_method = :authMethod', { authMethod: options.auth_method });
    }
    if (options.direction) {
      qb.andWhere('endpoint.direction = :direction', { direction: options.direction });
    }
    if (options.status) {
      qb.andWhere('endpoint.status = :status', { status: options.status });
    }
    if (options.active_only !== false) {
      qb.andWhere('endpoint.is_active = :active', { active: true });
    }
    if (options.search) {
      qb.andWhere(
        '(endpoint.name ILIKE :search OR endpoint.description ILIKE :search)',
        { search: `%${options.search}%` },
      );
    }
    if (options.tags && options.tags.length > 0) {
      const tagsConditions = options.tags.map((_, i) =>
        `endpoint.tags LIKE :tag${i}`
      );
      qb.andWhere(`(${tagsConditions.join(' OR ')})`, 
        options.tags.reduce((acc, tag, i) => ({ ...acc, [`tag${i}`]: `%${tag}%` }), {})
      );
    }

    const [data, total] = await qb
      .orderBy('endpoint.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit };
  }

  async getEndpoint(
    organizationId: string,
    endpointId: string,
  ): Promise<IntegrationEndpoint> {
    const endpoint = await this.endpointRepo.findOne({
      where: {
        id: endpointId,
        organization_id: organizationId,
      },
      relations: ['connections'],
    });

    if (!endpoint) {
      throw new NotFoundException('Endpoint not found');
    }

    return endpoint;
  }

  async updateEndpoint(
    organizationId: string,
    endpointId: string,
    dto: UpdateIntegrationEndpointDto,
    userId: string,
  ): Promise<IntegrationEndpoint> {
    const endpoint = await this.getEndpoint(organizationId, endpointId);

    // Update allowed fields
    if (dto.name !== undefined) endpoint.name = dto.name;
    if (dto.description !== undefined) endpoint.description = dto.description;
    if (dto.protocol !== undefined) endpoint.protocol = dto.protocol;
    if (dto.direction !== undefined) endpoint.direction = dto.direction;
    if (dto.auth_method !== undefined) endpoint.auth_method = dto.auth_method;
    if (dto.url !== undefined) endpoint.url = dto.url;
    if (dto.auth_config !== undefined) endpoint.auth_config = dto.auth_config;
    if (dto.headers !== undefined) endpoint.headers = dto.headers;
    if (dto.query_params !== undefined) endpoint.query_params = dto.query_params;
    if (dto.request_config !== undefined) endpoint.request_config = dto.request_config;
    if (dto.response_config !== undefined) endpoint.response_config = dto.response_config;
    if (dto.error_handling !== undefined) endpoint.error_handling = dto.error_handling;
    if (dto.tags !== undefined) endpoint.tags = dto.tags;
    if (dto.is_active !== undefined) endpoint.is_active = dto.is_active;
    if (dto.status !== undefined) endpoint.status = dto.status;
    if (dto.supports_encryption !== undefined) endpoint.supports_encryption = dto.supports_encryption;
    if (dto.requires_acknowledgment !== undefined) endpoint.requires_acknowledgment = dto.requires_acknowledgment;
    if (dto.metadata !== undefined) endpoint.metadata = dto.metadata;
    if (dto.events !== undefined) endpoint.events = dto.events;

    return await this.endpointRepo.save(endpoint);
  }

  async deleteEndpoint(
    organizationId: string,
    endpointId: string,
  ): Promise<void> {
    const endpoint = await this.getEndpoint(organizationId, endpointId);

    // Check for active connections
    const activeConnections = await this.connectionRepo.count({
      where: {
        endpoint_id: endpointId,
        organization_id: organizationId,
        status: In([ConnectionStatus.CONNECTED, ConnectionStatus.TESTING]),
      },
    });

    if (activeConnections > 0) {
      throw new ConflictException(
        'Cannot delete endpoint with active connections. Suspend connections first.',
      );
    }

    await this.endpointRepo.remove(endpoint);
  }

  // ==================== CONNECTIONS ====================

  async createConnection(
    organizationId: string,
    dto: CreateIntegrationConnectionDto,
    userId: string,
  ): Promise<IntegrationConnection> {
    // Verify endpoint exists
    const endpoint = await this.endpointRepo.findOne({
      where: {
        id: dto.endpoint_id,
        organization_id: organizationId,
      },
    });

    if (!endpoint) {
      throw new NotFoundException('Endpoint not found');
    }

    const connection = this.connectionRepo.create({
      organization_id: organizationId,
      endpoint_id: dto.endpoint_id,
      external_system_id: dto.external_system_id,
      external_system_name: dto.external_system_name,
      type: dto.type || ConnectionType.STANDARD,
      status: ConnectionStatus.CONNECTED,
      connection_config: dto.connection_config,
      data_mapping: dto.data_mapping,
      filters: dto.filters,
      validation_rules: dto.validation_rules,
      supported_events: dto.supported_events,
      metadata: dto.metadata,
      supports_encryption: dto.supports_encryption || false,
      requires_acknowledgment: dto.requires_acknowledgment || false,
      last_sync_position: 0,
    });

    return await this.connectionRepo.save(connection);
  }

  async listConnections(
    organizationId: string,
    options: {
      status?: ConnectionStatus;
      type?: ConnectionType;
      endpoint_id?: string;
      search?: string;
      active_only?: boolean;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{
    data: IntegrationConnection[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = options.page || 1;
    const limit = options.limit || 50;
    const skip = (page - 1) * limit;

    const qb = this.connectionRepo
      .createQueryBuilder('conn')
      .where('conn.organization_id = :orgId', { orgId: organizationId })
      .leftJoinAndSelect('conn.endpoint', 'endpoint');

    if (options.status) {
      qb.andWhere('conn.status = :status', { status: options.status });
    }
    if (options.type) {
      qb.andWhere('conn.type = :type', { type: options.type });
    }
    if (options.endpoint_id) {
      qb.andWhere('conn.endpoint_id = :endpointId', { endpointId: options.endpoint_id });
    }
    if (options.active_only !== false) {
      qb.andWhere('conn.status IN (:...statuses)', {
        statuses: [ConnectionStatus.CONNECTED, ConnectionStatus.TESTING],
      });
    }

    const [data, total] = await qb
      .orderBy('conn.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit };
  }

  async getConnection(
    organizationId: string,
    connectionId: string,
  ): Promise<IntegrationConnection> {
    const connection = await this.connectionRepo.findOne({
      where: {
        id: connectionId,
        organization_id: organizationId,
      },
      relations: ['endpoint'],
    });

    if (!connection) {
      throw new NotFoundException('Connection not found');
    }

    return connection;
  }

  async updateConnection(
    organizationId: string,
    connectionId: string,
    update: Partial<IntegrationConnection>,
    userId: string,
  ): Promise<IntegrationConnection> {
    const connection = await this.getConnection(organizationId, connectionId);

    if (update.status) connection.status = update.status;
    if (update.type) connection.type = update.type;
    if (update.connection_config) connection.connection_config = update.connection_config;
    if (update.data_mapping) connection.data_mapping = update.data_mapping;
    if (update.filters) connection.filters = update.filters;
    if (update.validation_rules) connection.validation_rules = update.validation_rules;
    if (update.supported_events) connection.supported_events = update.supported_events;
    if (update.metadata) connection.metadata = update.metadata;
    if (update.supports_encryption !== undefined) connection.supports_encryption = update.supports_encryption;
    if (update.requires_acknowledgment !== undefined) connection.requires_acknowledgment = update.requires_acknowledgment;

    if (update.status === ConnectionStatus.CONNECTED) {
      connection.last_sync_at = new Date();
    }

    return await this.connectionRepo.save(connection);
  }

  async testConnection(connectionId: string): Promise<{ status: string; message: string; latency_ms?: number }> {
    // This would actually test the connection in real implementation
    const connection = await this.connectionRepo.findOne({
      where: { id: connectionId },
      relations: ['endpoint'],
    });

    if (!connection) {
      return { status: 'error', message: 'Connection not found' };
    }

    // Simulate connection test
    const startTime = Date.now();
    // In production, this would make actual HTTP/gRPC/database calls
    const latency = Math.floor(Math.random() * 100) + 10;

    return {
      status: 'connected',
      message: `Successfully connected to ${connection.external_system_name}`,
      latency_ms: latency,
    };
  }

  async deleteConnection(
    organizationId: string,
    connectionId: string,
  ): Promise<void> {
    const connection = await this.getConnection(organizationId, connectionId);
    await this.connectionRepo.remove(connection);
  }

  // ==================== EVENTS ====================

  async receiveEvent(
    organizationId: string,
    dto: {
      endpoint_id: string;
      event_type: string;
      source_system: string;
      payload: Record<string, any>;
      correlation_id?: string;
      batch_id?: string;
      tags?: string[];
      context?: Record<string, any>;
    },
  ): Promise<IntegrationEvent> {
    // Verify connection exists
    const connection = await this.connectionRepo.findOne({
      where: {
        endpoint_id: dto.endpoint_id,
        organization_id: organizationId,
        status: ConnectionStatus.CONNECTED,
      },
    });

    if (!connection) {
      throw new BadRequestException('No active connection found for this endpoint');
    }

    const event = this.eventRepo.create({
      organization_id: organizationId,
      endpoint_id: dto.endpoint_id,
      source_connection_id: connection.id,
      event_type: dto.event_type,
      source_system: dto.source_system,
      status: EventStatus.RECEIVED,
      received_at: new Date(),
      payload: dto.payload,
      correlation_id: dto.correlation_id,
      batch_id: dto.batch_id,
      tags: dto.tags,
      context: dto.context,
    });

    this.logger.debug(
      `Event received: ${dto.event_type} from ${dto.source_system}`,
    );

    return await this.eventRepo.save(event);
  }

  async processEvent(
    organizationId: string,
    eventId: string,
    processorResult: { success: boolean; errorMessage?: string; processingTimeMs?: number },
  ): Promise<IntegrationEvent> {
    const event = await this.eventRepo.findOne({
      where: {
        id: eventId,
        organization_id: organizationId,
      },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    event.status = processorResult.success ? EventStatus.PROCESSED : EventStatus.FAILED;
    event.processed_at = new Date();
    event.processing_time_ms = processorResult.processingTimeMs || 0;

    if (!processorResult.success && processorResult.errorMessage) {
      event.error_message = processorResult.errorMessage;
      event.retry_count = (event.retry_count || 0) + 1;
    }

    return await this.eventRepo.save(event);
  }

  async listEvents(
    organizationId: string,
    options: {
      status?: EventStatus;
      event_type?: string;
      source_system?: string;
      date_from?: Date;
      date_to?: Date;
      correlation_id?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{
    data: IntegrationEvent[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = options.page || 1;
    const limit = options.limit || 50;
    const skip = (page - 1) * limit;

    const qb = this.eventRepo
      .createQueryBuilder('event')
      .where('event.organization_id = :orgId', { orgId: organizationId })
      .leftJoinAndSelect('event.endpoint', 'endpoint')
      .leftJoinAndSelect('event.sourceConnection', 'sourceConnection');

    if (options.status) {
      qb.andWhere('event.status = :status', { status: options.status });
    }
    if (options.event_type) {
      qb.andWhere('event.event_type = :eventType', { eventType: options.event_type });
    }
    if (options.source_system) {
      qb.andWhere('event.source_system = :sourceSystem', { sourceSystem: options.source_system });
    }
    if (options.correlation_id) {
      qb.andWhere('event.correlation_id = :correlationId', { correlationId: options.correlation_id });
    }
    if (options.date_from) {
      qb.andWhere('event.received_at >= :dateFrom', { dateFrom: options.date_from });
    }
    if (options.date_to) {
      qb.andWhere('event.received_at <= :dateTo', { dateTo: options.date_to });
    }

    const [data, total] = await qb
      .orderBy('event.received_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit };
  }

  // ==================== METRICS & HEALTH ====================

  async getIntegrationHealth(organizationId: string): Promise<{
    total_endpoints: number;
    active_endpoints: number;
    total_connections: number;
    active_connections: number;
    recent_events_count: number;
    failed_events_count: number;
    avg_processing_time_ms: number | null;
    endpoints_by_protocol: Record<string, number>;
    connections_by_status: Record<string, number>;
  }> {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    const [
      totalEndpoints,
      activeEndpoints,
      totalConnections,
      activeConnections,
      recentEvents,
      failedEvents,
      avgProcessingTime,
      endpointsByProtocol,
      connectionsByStatus,
    ] = await Promise.all([
      this.endpointRepo.count({ where: { organization_id: organizationId } }),
      this.endpointRepo.count({
        where: { organization_id: organizationId, is_active: true },
      }),
      this.connectionRepo.count({ where: { organization_id: organizationId } }),
      this.connectionRepo.count({
        where: {
          organization_id: organizationId,
          status: In([ConnectionStatus.CONNECTED, ConnectionStatus.TESTING]),
        },
      }),
      this.eventRepo.count({
        where: {
          organization_id: organizationId,
          received_at: Between(oneHourAgo, now),
        },
      }),
      this.eventRepo.count({
        where: {
          organization_id: organizationId,
          status: EventStatus.FAILED,
        },
      }),
      this.eventRepo.findOne({
        where: {
          organization_id: organizationId,
          processing_time_ms: Not(Null),
        },
        select: { processing_time_ms: true },
        order: { processing_time_ms: 'DESC' },
        take: 1,
      }),
      this.endpointRepo
        .createQueryBuilder('endpoint')
        .select('endpoint.protocol', 'protocol')
        .addCount('id')
        .where('endpoint.organization_id = :orgId', { orgId: organizationId })
        .groupBy('endpoint.protocol')
        .getRawMany(),
      this.connectionRepo
        .createQueryBuilder('conn')
        .select('conn.status', 'status')
        .addCount('id')
        .where('conn.organization_id = :orgId', { orgId: organizationId })
        .groupBy('conn.status')
        .getRawMany(),
    ]);

    return {
      total_endpoints: totalEndpoints,
      active_endpoints: activeEndpoints,
      total_connections: totalConnections,
      active_connections: activeConnections,
      recent_events_count: recentEvents,
      failed_events_count: failedEvents,
      avg_processing_time_ms: avgProcessingTime?.processing_time_ms || null,
      endpoints_by_protocol: Object.fromEntries(
        endpointsByProtocol.map((r) => [r.protocol, Number(r.count)]),
      ),
      connections_by_status: Object.fromEntries(
        connectionsByStatus.map((r) => [r.status, Number(r.count)]),
      ),
    };
  }

  async exportEvents(
    organizationId: string,
    options: {
      format?: 'json' | 'csv' | 'ndjson';
      date_from?: Date;
      date_to?: Date;
      event_types?: string[];
    } = {},
  ): Promise<string> {
    const qb = this.eventRepo
      .createQueryBuilder('event')
      .where('event.organization_id = :orgId', { orgId: organizationId });

    if (options.date_from) {
      qb.andWhere('event.received_at >= :dateFrom', { dateFrom: options.date_from });
    }
    if (options.date_to) {
      qb.andWhere('event.received_at <= :dateTo', { dateTo: options.date_to });
    }
    if (options.event_types && options.event_types.length > 0) {
      qb.andWhere('event.event_type IN (:...eventTypes)', { eventTypes: options.event_types });
    }

    const events = await qb.getMany();

    if (options.format === 'csv') {
      const headers = [
        'id', 'event_type', 'source_system', 'status', 'received_at',
        'processed_at', 'processing_time_ms', 'correlation_id', 'tags', 'payload'
      ];
      const rows = events.map((e) =>
        [
          e.id,
          e.event_type,
          e.source_system,
          e.status,
          e.received_at.toISOString(),
          e.processed_at?.toISOString() || '',
          e.processing_time_ms?.toString() || '0',
          e.correlation_id || '',
          (e.tags || []).join(';'),
          JSON.stringify(e.payload).replace(/"/g, '""'),
        ].join(','),
      );
      return [headers.join(','), ...rows].join('\n');
    }

    return JSON.stringify(events, null, 2);
  }
}

// Helper for PostgreSQL Not operator
import { Not, Null } from 'typeorm';