import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Webhook } from './webhook.entity';
import { WebhookEvent } from './webhook.entity';

export enum DeliveryStatus {
  PENDING = 'pending',
  SENT = 'sent',
  SUCCESS = 'success',
  FAILED = 'failed',
  RETRYING = 'retrying',
  ABANDONED = 'abandoned',
}

@Entity('webhook_deliveries')
@Index(['webhook_id', 'status'])
@Index(['event', 'created_at'])
@Index(['organization_id', 'created_at'])
export class WebhookDelivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  webhook_id: string;

  @ManyToOne(() => Webhook, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'webhook_id' })
  webhook: Webhook;

  @Column({
    type: 'enum',
    enum: WebhookEvent,
  })
  event: WebhookEvent;

  @Column({ type: 'int' })
  attempt: number;

  @Column({
    type: 'enum',
    enum: DeliveryStatus,
    default: DeliveryStatus.PENDING,
  })
  status: DeliveryStatus;

  @Column('simple-json')
  payload: any;

  @Column('simple-json')
  request_headers: Record<string, string>;

  @Column('text')
  request_body: string;

  @Column({ nullable: true })
  response_status: number;

  @Column('simple-json', { nullable: true })
  response_headers: Record<string, string>;

  @Column('text', { nullable: true })
  response_body: string;

  @Column({ nullable: true })
  error: string;

  @Column({ type: 'int', default: 0 })
  duration_ms: number;

  @CreateDateColumn()
  created_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface DeliveryStats {
  total: number;
  successful: number;
  failed: number;
  pending: number;
  retrying: number;
  abandoned: number;
  success_rate: number;
  avg_duration_ms: number;
  by_status: Record<string, number>;
  by_event: Record<string, number>;
  timeline: Array<{
    date: string;
    total: number;
    successful: number;
    failed: number;
  }>;
}
