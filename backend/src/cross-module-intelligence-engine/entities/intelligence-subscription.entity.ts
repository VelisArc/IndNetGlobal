import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('intelligence_subscriptions')
@Index(['tenantId', 'isActive'])
@Index(['subscriptionType', 'isActive'])
export class IntelligenceSubscription {
  @PrimaryColumn('uuid')
  subscriptionId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 50 })
  subscriptionType: string;

  @Column({ length: 200 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column('jsonb')
  filters: any;

  @Column('jsonb', { nullable: true })
  modules: string[];

  @Column('jsonb', { nullable: true })
  insightTypes: string[];

  @Column({ length: 20, default: 'realtime' })
  deliveryMode: string;

  @Column({ length: 100, nullable: true })
  webhookUrl: string;

  @Column('jsonb', { nullable: true })
  notificationConfig: any;

  @Column({ default: true })
  isActive: boolean;

  @Column({ nullable: true })
  lastDeliveredAt: Date;

  @Column({ default: 0 })
  deliveryCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}