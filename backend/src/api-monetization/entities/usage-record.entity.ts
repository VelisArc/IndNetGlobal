import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

/**
 * A raw usage record for a single API call, used for metering and billing.
 */
@Entity('api_usage_records')
@Index(['subscription_id', 'timestamp'])
@Index(['organization_id', 'timestamp'])
@Index(['endpoint'])
export class UsageRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'subscription_id', type: 'uuid' })
  subscription_id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ length: 200 })
  endpoint: string;

  @Column({ length: 10 })
  method: string;

  @Column({ name: 'response_status', type: 'int' })
  response_status: number;

  @Column({ name: 'request_size', type: 'int', default: 0 })
  request_size: number;

  @Column({ name: 'response_size', type: 'int', default: 0 })
  response_size: number;

  @Column({ name: 'duration_ms', type: 'int', default: 0 })
  duration_ms: number;

  @Column({ name: 'timestamp', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  timestamp: Date;
}
