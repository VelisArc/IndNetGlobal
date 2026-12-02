import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

@Entity('rule_schedules')
@Index(['organization_id', 'rule_id'])
@Index(['next_run_at'])
export class RuleSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  rule_id: string;

  @Column({ length: 100 })
  cron_expression: string;

  @Column({ length: 80, default: 'UTC' })
  timezone: string;

  @Column({ default: true })
  is_active: boolean;

  @Column({ nullable: true })
  next_run_at: Date | null;

  @Column({ nullable: true })
  last_run_at: Date | null;

  @CreateDateColumn()
  created_at: Date;
}
