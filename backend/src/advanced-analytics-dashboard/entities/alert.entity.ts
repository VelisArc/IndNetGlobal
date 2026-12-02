import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
} from 'typeorm';

@Entity('analytics_alerts')
@Index(['organization_id'])
@Index(['status'])
@Index(['severity'])
@Index(['category'])
@Index(['source_type', 'source_id'])
export class Alert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium',
  })
  severity: string;

  @Column({ length: 100, nullable: true })
  @Index()
  category: string;

  @Column({ length: 100 })
  @Index()
  source_type: string;

  @Column({ length: 100 })
  @Index()
  source_id: string;

  @Column({ type: 'jsonb', nullable: true })
  condition: Record<string, any>;

  @Column({ type: 'decimal', precision: 15, scale: 6, nullable: true })
  threshold: number;

  @Column({ type: 'decimal', precision: 15, scale: 6, nullable: true })
  current_value: number;

  @Column({
    type: 'enum',
    enum: ['active', 'acknowledged', 'resolved', 'dismissed'],
    default: 'active',
  })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by: string;

  @Column({ nullable: true })
  acknowledged_at: Date;

  @Column({ type: 'uuid', nullable: true })
  resolved_by: string;

  @Column({ nullable: true })
  resolved_at: Date;

  @Column({ type: 'text', nullable: true })
  resolution_notes: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}