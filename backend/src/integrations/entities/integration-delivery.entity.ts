import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import type { IntegrationTopic } from '../integration-events.policy';
import { IntegrationSubscription } from './integration-subscription.entity';

/** Durable per-subscription delivery. The payload contains no audit metadata. */
@Entity('integration_deliveries')
@Index('UQ_integration_delivery_event', ['subscription_id', 'audit_event_id'], { unique: true })
@Index('IDX_integration_delivery_pending', ['organization_id', 'api_key_id', 'acknowledged_at', 'lease_until'])
@Index('IDX_integration_delivery_retention', ['acknowledged_at', 'id'])
@Index('IDX_integration_delivery_available', ['organization_id', 'api_key_id', 'dead_lettered_at', 'acknowledged_at', 'available_at'])
@Index('IDX_integration_delivery_history', ['organization_id', 'subscription_id', 'created_at', 'id'])
export class IntegrationDelivery {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') subscription_id: string;
  @ManyToOne(() => IntegrationSubscription, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'subscription_id' }) subscription?: IntegrationSubscription;
  @Column('uuid') api_key_id: string;
  @Column('uuid') audit_event_id: string;
  @Column('varchar', { length: 30 }) topic: IntegrationTopic;
  @Column('varchar', { length: 100 }) action: string;
  @Column('varchar', { length: 100 }) resource_type: string;
  @Column('varchar', { length: 255 }) resource_id: string;
  @Column({ type: Date }) occurred_at: Date;
  @Column({ default: 0 }) attempts: number;
  @Column({ type: Date, default: () => 'CURRENT_TIMESTAMP' }) available_at: Date;
  @Column({ type: Date, nullable: true }) dead_lettered_at: Date | null;
  @Column({ type: 'uuid', nullable: true }) lease_token: string | null;
  @Column({ type: Date, nullable: true }) lease_until: Date | null;
  @Column({ type: Date, nullable: true }) acknowledged_at: Date | null;
  @CreateDateColumn() created_at: Date;
}
