import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('webhook_endpoints')
@Index(['tenantId', 'isActive'])
@Index(['connectorId', 'isActive'])
export class WebhookEndpoint {
  @PrimaryColumn('uuid')
  endpointId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 100, nullable: true })
  connectorId: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 500 })
  url: string;

  @Column('jsonb', { nullable: true })
  headers: any;

  @Column('jsonb', { nullable: true })
  events: string[];

  @Column({ length: 50, nullable: true })
  secret: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: 0 })
  deliveryCount: number;

  @Column({ default: 0 })
  failureCount: number;

  @Column({ nullable: true })
  lastDeliveryAt: Date;

  @Column({ nullable: true })
  lastSuccessAt: Date;

  @Column({ nullable: true })
  lastFailureAt: Date;

  @Column('text', { nullable: true })
  lastError: string;

  @Column({ default: 3 })
  retryLimit: number;

  @Column({ default: 5000 })
  timeoutMs: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}