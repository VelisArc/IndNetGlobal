import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import type { IntegrationTopic } from '../integration-events.policy';

@Entity('integration_subscriptions')
@Index('UQ_integration_subscription_key_topic', ['organization_id', 'api_key_id', 'topic'], { unique: true })
@Index('IDX_integration_subscription_listing', ['organization_id', 'created_at', 'id'])
export class IntegrationSubscription {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') api_key_id: string;
  @Column('varchar', { length: 30 }) topic: IntegrationTopic;
  @Column({ default: true }) enabled: boolean;
  @Column('uuid') created_by: string;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
