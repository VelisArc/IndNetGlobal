import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

@Entity('ai_agent_execution_metrics')
@Index(['execution_id'])
@Index(['metric_type', 'created_at'])
@Index(['created_at'])
export class ExecutionMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  execution_id: string;

  @Column({ length: 50 })
  @Index()
  metric_type: string;

  @Column('decimal', { precision: 15, scale: 6 })
  value: number;

  @Column({ type: 'simple-json', nullable: true })
  tags: Record<string, string>;

  @Column({ length: 50, nullable: true })
  unit: string;

  @Column({ nullable: true })
  @Index()
  created_at: Date;

  @Column({ nullable: true })
  expires_at: Date;

  @CreateDateColumn()
  created: Date;

  @UpdateDateColumn()
  updated: Date;
}