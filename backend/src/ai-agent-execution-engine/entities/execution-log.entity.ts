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

@Entity('ai_agent_execution_logs')
@Index(['execution_id', 'timestamp'])
@Index(['level', 'timestamp'])
export class ExecutionLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  execution_id: string;

  @Column({ type: 'enum', enum: ['debug', 'info', 'warn', 'error'] })
  level: 'debug' | 'info' | 'warn' | 'error';

  @Column('text')
  message: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  @Index()
  timestamp: Date;

  @Column({ nullable: true })
  worker_id: string;

  @Column({ nullable: true })
  trace_id: string;

  @Column({ nullable: true })
  span_id: string;

  @Column({ nullable: true })
  parent_span_id: string;

  @Column({ default: 0 })
  duration_ms: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}