import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('webhook_deliveries')
@Index(['endpointId', 'createdAt'])
@Index(['status', 'createdAt'])
@Index(['eventId'])
export class WebhookDelivery {
  @PrimaryColumn('uuid')
  deliveryId: string;

  @Column({ length: 100 })
  endpointId: string;

  @Column({ length: 100 })
  eventId: string;

  @Column({ length: 50 })
  eventType: string;

  @Column({ length: 20, default: 'pending' })
  status: string;

  @Column('jsonb')
  payload: any;

  @Column({ nullable: true })
  responseStatus: number;

  @Column('text', { nullable: true })
  responseBody: string;

  @Column('text', { nullable: true })
  errorMessage: string;

  @Column({ default: 0 })
  attempt: number;

  @Column({ nullable: true })
  nextRetryAt: Date;

  @Column({ nullable: true })
  deliveredAt: Date;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;
}