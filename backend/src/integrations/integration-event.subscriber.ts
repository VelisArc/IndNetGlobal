import { EntitySubscriberInterface, EventSubscriber, InsertEvent } from 'typeorm';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { IntegrationSubscription } from './entities/integration-subscription.entity';
import { IntegrationDelivery } from './entities/integration-delivery.entity';
import { integrationTopic } from './integration-events.policy';

/** Runs in the audit insert transaction, including direct repository saves. */
@EventSubscriber()
export class IntegrationEventSubscriber implements EntitySubscriberInterface<AuditLog> {
  listenTo() { return AuditLog; }

  async afterInsert(event: InsertEvent<AuditLog>) {
    const log = event.entity;
    if (!log?.id || !log.organization_id || !log.resource_id || log.resource_id.length > 255) return;
    const topic = integrationTopic(log.action, log.resource_type);
    if (!topic) return;
    const subscriptions = await event.manager.getRepository(IntegrationSubscription).findBy({
      organization_id: log.organization_id, topic, enabled: true,
    });
    if (!subscriptions.length) return;
    await event.manager.getRepository(IntegrationDelivery).insert(subscriptions.map(subscription => ({
      organization_id: log.organization_id, subscription_id: subscription.id, api_key_id: subscription.api_key_id,
      audit_event_id: log.id, topic, action: log.action, resource_type: log.resource_type,
      resource_id: log.resource_id, occurred_at: log.created_at || new Date(),
    })));
  }
}
