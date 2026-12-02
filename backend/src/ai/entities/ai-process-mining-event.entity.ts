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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export type ProcessEventType =
  | 'workflow_start'
  | 'workflow_complete'
  | 'approval_requested'
  | 'approval_granted'
  | 'approval_rejected'
  | 'task_created'
  | 'task_started'
  | 'task_completed'
  | 'task_delayed'
  | 'task_reassigned'
  | 'procurement_request'
  | 'rfq_sent'
  | 'quote_received'
  | 'quote_accepted'
  | 'po_created'
  | 'po_approved'
  | 'shipment_created'
  | 'shipment_delivered'
  | 'invoice_received'
  | 'payment_processed'
  | 'quality_inspection'
  | 'compliance_check'
  | 'custom'
  | 'other';

export type ProcessEventStatus = 'started' | 'completed' | 'pending' | 'failed' | 'cancelled';

@Entity('ai_process_mining_events')
@Index(['organization_id', 'case_id'])
@Index(['organization_id', 'event_type'])
@Index(['organization_id', 'start_time'])
@Index(['case_id', 'start_time'])
export class AiProcessMiningEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization?: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  actor_id?: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'actor_id' })
  actor?: User;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  event_type!: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  event_name?: string;

  @Column()
  @Index()
  case_id!: string;

  @Column({ type: 'uuid', nullable: true })
  activity_id?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  process_type?: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  resource_type?: string;

  @Column({ type: 'uuid', nullable: true })
  resource_id?: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  status!: string;

  @Column()
  start_time!: Date;

  @Column({ type: 'timestamp', nullable: true })
  end_time?: Date;

  @Column({ type: 'bigint', nullable: true })
  duration_ms?: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  actor_role?: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  branch_name?: string;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata?: Record<string, any>;

  @Column({ type: 'varchar', length: 100, nullable: true })
  correlation_id?: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}