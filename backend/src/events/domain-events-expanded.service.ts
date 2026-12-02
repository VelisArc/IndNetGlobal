import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { Injectable as Di } from '@nestjs/common';

// Enhanced Domain Event Service with WebSocket support, event sourcing, and replay

export interface DomainEvent {
  event_id: string;
  event_type: string;
  aggregate_id: string;
  aggregate_type: string;
  version: number;
  payload: Record<string, any>;
  metadata?: Record<string, any>;
  organization_id?: string;
  user_id?: string;
  timestamp: Date;
}

export interface EventHandler<T = any> {
  eventType: string | RegExp;
  handler: (event: T & DomainEvent) => Promise<void>;
}

@Injectable()
export class DomainEventsExpandedService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DomainEventsExpandedService.name);
  private readonly eventHandlers: EventHandler[] = [];
  private readonly eventBuffer: DomainEvent[] = [];
  private readonly eventStore: Map<string, DomainEvent[]> = new Map();
  private readonly subscribedClients: Map<string, Set<Function>> = new Map();
  private eventSequence = 0;

  onModuleInit() {
    this.logger.log('Domain Events Expanded Service initialized');
  }

  onModuleDestroy() {
    this.logger.log('Domain Events Expanded Service destroyed');
  }

  // ============================================================
  // EVENT PUBLICATION
  // ============================================================

  async publishEvent(
    eventType: string,
    aggregateId: string,
    aggregateType: string,
    payload: Record<string, any>,
    options?: {
      organizationId?: string;
      userId?: string;
      metadata?: Record<string, any>;
    },
  ): Promise<DomainEvent> {
    const event: DomainEvent = {
      event_id: `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      event_type: eventType,
      aggregate_id: aggregateId,
      aggregate_type: aggregateType,
      version: ++this.eventSequence,
      payload,
      metadata: options?.metadata || {},
      organization_id: options?.organizationId || null,
      user_id: options?.userId || null,
      timestamp: new Date(),
    };

    // Store in event store
    if (!this.eventStore.has(eventType)) {
      this.eventStore.set(eventType, []);
    }
    this.eventStore.get(eventType)!.push(event);

    // Keep buffer size manageable
    this.eventBuffer.push(event);
    if (this.eventBuffer.length > 10000) {
      this.eventBuffer.splice(0, 5000);
    }

    // Notify handlers
    await this.notifyHandlers(event);

    // Notify WebSocket subscribers
    this.notifySubscribers(event);

    this.logger.log(`Domain event published: ${eventType} for ${aggregateType}:${aggregateId}`);

    return event;
  }

  async publishEvents(events: Array<{
    eventType: string;
    aggregateId: string;
    aggregateType: string;
    payload: Record<string, any>;
    organizationId?: string;
    userId?: string;
    metadata?: Record<string, any>;
  }>): Promise<DomainEvent[]> {
    const results: DomainEvent[] = [];

    // Transaction-like batch publish
    for (const evt of events) {
      const event = await this.publishEvent(
        evt.eventType,
        evt.aggregateId,
        evt.aggregateType,
        evt.payload,
        {
          organizationId: evt.organizationId,
          userId: evt.userId,
          metadata: evt.metadata,
        },
      );
      results.push(event);
    }

    return results;
  }

  // ============================================================
  // EVENT HANDLERS
  // ============================================================

  registerHandler<T extends DomainEvent>(handler: EventHandler<T>): void {
    this.eventHandlers.push(handler as EventHandler);
    this.logger.log(`Registered handler for: ${handler.eventType}`);
  }

  unregisterHandler(eventType: string): void {
    const before = this.eventHandlers.length;
    this.eventHandlers = this.eventHandlers.filter(
      (h) => h.eventType !== eventType,
    );
    if (this.eventHandlers.length < before) {
      this.logger.log(`Unregistered handler for: ${eventType}`);
    }
  }

  private async notifyHandlers(event: DomainEvent): Promise<void> {
    for (const handler of this.eventHandlers) {
      try {
        if (handler.eventType instanceof RegExp) {
          if (handler.eventType.test(event.event_type)) {
            await handler.handler(event as any);
          }
        } else if (handler.eventType === event.event_type) {
          await handler.handler(event as any);
        }
      } catch (error) {
        this.logger.error(
          `Handler error for ${event.event_type}: ${error.message}`,
        );
      }
    }
  }

  // ============================================================
  // EVENT QUERY & RETRIEVAL
  // ============================================================

  async getEventsByType(
    eventType: string,
    options?: {
      limit?: number;
      since?: Date;
      organizationId?: string;
    },
  ): Promise<DomainEvent[]> {
    const all = this.eventStore.get(eventType) || [];
    let filtered = all;

    if (options?.since) {
      filtered = filtered.filter(
        (e) => e.timestamp >= options!.since!,
      );
    }
    if (options?.organizationId) {
      filtered = filtered.filter(
        (e) => e.organization_id === options!.organizationId,
      );
    }

    return filtered.slice(-(options?.limit || 100));
  }

  async getEventsByAggregate(
    aggregateId: string,
    aggregateType?: string,
  ): Promise<DomainEvent[]> {
    const allEvents: DomainEvent[] = [];
    for (const events of this.eventStore.values()) {
      allEvents.push(...events);
    }

    return allEvents.filter(
      (e) =>
        e.aggregate_id === aggregateId &&
        (!aggregateType || e.aggregate_type === aggregateType),
    );
  }

  async getEventsByOrganization(
    organizationId: string,
    options?: {
      limit?: number;
      eventType?: string;
      since?: Date;
    },
  ): Promise<DomainEvent[]> {
    const allEvents: DomainEvent[] = [];
    for (const events of this.eventStore.values()) {
      allEvents.push(...events);
    }

    let filtered = allEvents.filter((e) => e.organization_id === organizationId);

    if (options?.eventType) {
      filtered = filtered.filter((e) => e.event_type === options.eventType);
    }
    if (options?.since) {
      filtered = filtered.filter((e) => e.timestamp >= options!.since!);
    }

    return filtered.slice(-(options?.limit || 100));
  }

  async getEventSequence(
    aggregateId: string,
    aggregateType: string,
  ): Promise<number> {
    const events = await this.getEventsByAggregate(aggregateId, aggregateType);
    if (events.length === 0) return 0;
    return Math.max(...events.map((e) => e.version));
  }

  // ============================================================
  // EVENT REPLAY & SOURCING
  // ============================================================

  async replayEvents(
    aggregateId: string,
    aggregateType: string,
    fromVersion?: number,
  ): Promise<DomainEvent[]> {
    const events = await this.getEventsByAggregate(aggregateId, aggregateType);

    let replayFrom = events[0];
    if (fromVersion) {
      const startIndex = events.findIndex((e) => e.version >= fromVersion);
      if (startIndex >= 0) {
        return events.slice(startIndex);
      }
    }

    return events;
  }

  async rebuildAggregateState(
    aggregateId: string,
    aggregateType: string,
    reducer: (state: any, event: DomainEvent) => any,
    initialState: any = {},
  ): Promise<any> {
    const events = await this.getEventsByAggregate(aggregateId, aggregateType);
    events.sort((a, b) => a.version - b.version);

    let state = initialState;
    for (const event of events) {
      state = reducer(state, event);
    }

    return state;
  }

  // ============================================================
  // WEBSOCKET SUBSCRIPTION MANAGEMENT
  // ============================================================

  subscribe(
    clientId: string,
    callback: (event: DomainEvent) => void,
    options?: {
      eventTypes?: string[];
      organizationId?: string;
    },
  ): void {
    if (!this.subscribedClients.has(clientId)) {
      this.subscribedClients.set(clientId, new Set());
    }
    this.subscribedClients.get(clientId)!.add(callback);

    this.logger.log(`Client subscribed: ${clientId}`);

    // Send buffered events matching criteria
    const recentEvents = this.eventBuffer
      .filter((e) => {
        if (options?.eventTypes && !options.eventTypes.includes(e.event_type)) {
          return false;
        }
        if (options?.organizationId && e.organization_id !== options.organizationId) {
          return false;
        }
        return true;
      })
      .slice(-50);

    for (const event of recentEvents) {
      try {
        callback(event);
      } catch (error) {
        this.logger.error(`Callback error for client ${clientId}: ${error.message}`);
      }
    }
  }

  unsubscribe(clientId: string): void {
    this.subscribedClients.delete(clientId);
    this.logger.log(`Client unsubscribed: ${clientId}`);
  }

  private notifySubscribers(event: DomainEvent): void {
    for (const [clientId, callbacks] of this.subscribedClients.entries()) {
      for (const callback of callbacks) {
        try {
          callback(event);
        } catch (error) {
          this.logger.error(
            `Subscriber error for ${clientId}: ${error.message}`,
          );
        }
      }
    }
  }

  // ============================================================
  // EVENT METRICS & MONITORING
  // ============================================================

  async getEventMetrics(options?: {
    organizationId?: string;
    since?: Date;
    until?: Date;
  }): Promise<{
    total_events: number;
    events_by_type: Record<string, number>;
    events_by_hour: Array<{ hour: string; count: number }>;
    top_aggregates: Array<{ aggregate_type: string; aggregate_id: string; count: number }>;
    avg_events_per_hour: number;
  }> {
    const allEvents: DomainEvent[] = [];
    for (const events of this.eventStore.values()) {
      allEvents.push(...events);
    }

    let filtered = allEvents;

    if (options?.organizationId) {
      filtered = filtered.filter((e) => e.organization_id === options!.organizationId);
    }
    if (options?.since) {
      filtered = filtered.filter((e) => e.timestamp >= options!.since!);
    }
    if (options?.until) {
      filtered = filtered.filter((e) => e.timestamp <= options!.until!);
    }

    const eventsByType: Record<string, number> = {};
    const eventsByHour: Record<string, number> = {};
    const aggregateCounts: Record<string, number> = {};

    for (const event of filtered) {
      eventsByType[event.event_type] = (eventsByType[event.event_type] || 0) + 1;

      const hourKey = event.timestamp.toISOString().slice(0, 13);
      eventsByHour[hourKey] = (eventsByHour[hourKey] || 0) + 1;

      const aggKey = `${event.aggregate_type}:${event.aggregate_id}`;
      aggregateCounts[aggKey] = (aggregateCounts[aggKey] || 0) + 1;
    }

    const topAggregates = Object.entries(aggregateCounts)
      .map(([key, count]) => {
        const [type, id] = key.split(':');
        return { aggregate_type: type, aggregate_id: id, count };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const hoursSpan = Math.max(1, Math.ceil(
      (new Date().getTime() - new Date(filtered[0]?.timestamp || 0).getTime()) / (1000 * 60 * 60)
    ));

    return {
      total_events: filtered.length,
      events_by_type: eventsByType,
      events_by_hour: Object.entries(eventsByHour)
        .map(([hour, count]) => ({ hour, count }))
        .sort((a, b) => a.hour.localeCompare(b.hour)),
      top_aggregates: topAggregates,
      avg_events_per_hour: Math.round(filtered.length / hoursSpan),
    };
  }

  async getEventStoreStats(): Promise<{
    total_types: number;
    events_by_type: Record<string, number>;
    total_events: number;
    subscriber_count: number;
  }> {
    const eventsByType: Record<string, number> = {};
    let total = 0;

    for (const [type, events] of this.eventStore.entries()) {
      eventsByType[type] = events.length;
      total += events.length;
    }

    return {
      total_types: this.eventStore.size,
      events_by_type: eventsByType,
      total_events: total,
      subscriber_count: this.subscribedClients.size,
    };
  }

  // ============================================================
  // BULK EVENT OPERATIONS
  // ============================================================

  async clearEvents(options?: {
    eventType?: string;
    olderThan?: Date;
    organizationId?: string;
  }): Promise<{ deleted: number }> {
    let deleted = 0;

    for (const [type, events] of this.eventStore.entries()) {
      if (options?.eventType && type !== options.eventType) continue;

      const before = events.length;
      const remaining = events.filter((e) => {
        if (options?.olderThan && e.timestamp >= options.olderThan!) return true;
        if (options?.organizationId && e.organization_id !== options.organizationId) return true;
        return false;
      });

      this.eventStore.set(type, remaining);
      deleted += before - remaining.length;
    }

    this.logger.log(`Cleared ${deleted} events from store`);
    return { deleted };
  }

  async exportEvents(options?: {
    eventType?: string;
    since?: Date;
    until?: Date;
    organizationId?: string;
    format: 'json' | 'jsonl';
  } = { format: 'json' }): Promise<{ filename: string; content: string; mime_type: string }> {
    const allEvents: DomainEvent[] = [];
    for (const events of this.eventStore.values()) {
      allEvents.push(...events);
    }

    let filtered = allEvents;

    if (options.eventType) {
      filtered = filtered.filter((e) => e.event_type === options.eventType);
    }
    if (options.since) {
      filtered = filtered.filter((e) => e.timestamp >= options.since!);
    }
    if (options.until) {
      filtered = filtered.filter((e) => e.timestamp <= options.until!);
    }
    if (options.organizationId) {
      filtered = filtered.filter((e) => e.organization_id === options.organizationId);
    }

    const content =
      options.format === 'jsonl'
        ? filtered.map((e) => JSON.stringify(e)).join('\n')
        : JSON.stringify(filtered, null, 2);

    return {
      filename: `domain-events-${new Date().toISOString().split('T')[0]}.${
        options.format
      }`,
      content,
      mime_type:
        options.format === 'json' ? 'application/json' : 'application/x-jsonl',
    };
  }
}