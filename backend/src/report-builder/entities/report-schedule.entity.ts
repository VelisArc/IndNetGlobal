import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

@Entity('report_schedules')
@Index(['organization_id', 'template_id'])
@Index(['next_run_at'])
export class ReportSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  template_id: string;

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

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  delivery_config: Record<string, any> | null;

  @CreateDateColumn()
  created_at: Date;
}
