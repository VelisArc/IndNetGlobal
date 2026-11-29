import { Injectable, Logger } from '@nestjs/common';

/**
 * Internal, in-process domain event bus.
 *
 * Domain services already publish business events through
 * `WebhooksService.dispatchEvent`. That emitter is intentionally outbound
 * (HTTP receivers), so internal reactions — such as the workspace automation
 * engine — had no way to observe the same events without every module
 * depending on the automation module. This service is the single fan-out point:
 * producers keep calling the API they already use, and consumers register a
 * handler at boot.
 *
 * Handlers must never throw: failures are logged and isolated so a broken
 * automation rule cannot roll back or fail a purchase, receipt or payment.
 */
export interface DomainEvent {
  organization_id: string;
  event_type: string;
  data: Record<string, any>;
  occurred_at?: Date;
}

export type DomainEventHandler = (
  event: DomainEvent,
) => void | Promise<void>;

@Injectable()
export class DomainEventsService {
  private readonly logger = new Logger(DomainEventsService.name);
  private readonly handlers: DomainEventHandler[] = [];

  /**
   * Register a listener. Duplicate registrations are ignored so a module
   * re-import by DI (or a hot restart in tests) cannot double-execute rules.
   */
  register(handler: DomainEventHandler): void {
    if (typeof handler !== 'function') return;
    if (this.handlers.includes(handler)) return;
    this.handlers.push(handler);
  }

  get listenerCount(): number {
    return this.handlers.length;
  }

  async emit(event: DomainEvent): Promise<void> {
    if (!event?.organization_id || !event?.event_type) return;
    if (!this.handlers.length) return;

    const settled: DomainEvent = {
      ...event,
      occurred_at: event.occurred_at || new Date(),
      data: event.data && typeof event.data === 'object' ? event.data : {},
    };

    const results = await Promise.allSettled(
      this.handlers.map((handler) => Promise.resolve(handler(settled))),
    );
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        this.logger.warn(
          `Domain event handler #${index} failed for ${settled.event_type} (${settled.organization_id}): ${
            result.reason?.message || result.reason
          }`,
        );
      }
    });
  }
}