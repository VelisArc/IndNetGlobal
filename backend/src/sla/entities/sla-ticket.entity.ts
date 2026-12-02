import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type SlaTicketStatus = 'open' | 'in_progress' | 'paused' | 'resolved' | 'breached' | 'closed';
export type SlaTicketPriority = 'low' | 'medium' | 'high' | 'critical';

@Entity('sla_tickets')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'priority'])
@Index(['breach_at'])
export class SlaTicket {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assignee_id?: string;

  @Column({ type: 'varchar', length: 300 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'varchar', length: 20 })
  priority: SlaTicketPriority = 'medium';

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: SlaTicketStatus = 'open';

  @Column({ type: 'varchar', length: 50, nullable: true })
  source_type?: string;

  @Column({ type: 'uuid', nullable: true })
  source_id?: string;

  @Column({ type: Date })
  started_at!: Date;

  @Column({ type: 'int', default: 0 })
  target_minutes!: number;

  @Column({ type: Date, nullable: true })
  breach_at?: Date;

  @Column({ type: Date, nullable: true })
  first_responded_at?: Date;

  @Column({ type: Date, nullable: true })
  resolved_at?: Date;

  @Column({ type: 'boolean', default: false })
  is_breached!: boolean;

  @Column({ type: 'int', default: 0 })
  elapsed_minutes!: number;

  @Column({ type: 'simple-json', nullable: true })
  meta?: Record<string, any>;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
