import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DomainEventsService, DomainEvent } from '../events/domain-events.service';
import { EnterpriseIntegrationBusService } from './enterprise-integration-bus.service';

/**
 * EIB Bridge.
 *
 * Subscribes to the platform-wide domain event bus and republishes selected
 * business events onto the Enterprise Integration Bus. This is how existing
 * modules (procurement, inventory, payment, shipment, ...) participate in the
 * EIB without every module importing the EIB directly — keeping the platform
 * loosely coupled while giving every business event a canonical integration
 * topic.
 *
 * Handlers never throw: a broken bridge rule is logged and isolated.
 */
@Injectable()
export class EibBridge implements OnModuleInit {
  private readonly logger = new Logger(EibBridge.name);

  constructor(
    private readonly domainEvents: DomainEventsService,
    private readonly bus: EnterpriseIntegrationBusService,
  ) {}

  onModuleInit(): void {
    this.domainEvents.register((event: DomainEvent) => {
      void this.forward(event);
    });
    this.logger.log('[EIB Bridge] Connected to domain event bus');
  }

  private async forward(event: DomainEvent): Promise<void> {
    const { organization_id, event_type, data } = event;
    if (!organization_id || !event_type) return;

    const topic = `domain.${event_type}`;
    try {
      await this.bus.publish({
        organization_id,
        topic,
        payload: data,
        subject: event_type,
        message_type: 'integration_event',
        correlation_id: data?.correlation_id,
        headers: {
          source: 'domain_events',
          occurred_at: event.occurred_at,
        },
        validate_schema: false,
        actor_user_id: data?.actor_user_id,
      });
    } catch (err) {
      this.logger.warn(
        `[EIB Bridge] Failed to forward ${event_type}: ${err?.message || err}`,
      );
    }
  }
}
