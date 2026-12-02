import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

@Entity('rule_executions')
@Index(['organization_id', 'rule_id'])
@Index(['status'])
@Index(['started_at'])
export class RuleExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  rule_id: string;

  @Column({ type: 'enum', enum: ['pending', 'running', 'completed', 'failed', 'skipped'], default: 'pending' })
  status: string;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  trigger_data: Record<string, any> | null;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  results: Record<string, any> | null;

  @Column({ type: 'text', nullable: true })
  error_message: string | null;

  @Column({ type: 'int', nullable: true })
  duration_ms: number | null;

  @Column()
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;
}
