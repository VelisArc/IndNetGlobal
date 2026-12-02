import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

export type ExportFormat = 'pdf' | 'excel' | 'csv';

@Entity('report_executions')
@Index(['organization_id', 'template_id'])
@Index(['status'])
@Index(['started_at'])
export class ReportExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  template_id: string;

  @Column({ type: 'enum', enum: ['pending', 'running', 'completed', 'failed'], default: 'pending' })
  status: string;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  parameters: Record<string, any> | null;

  @Column({ type: 'int', nullable: true })
  row_count: number | null;

  @Column({ length: 500, nullable: true })
  file_url: string | null;

  @Column({ type: 'enum', enum: ['pdf', 'excel', 'csv'], nullable: true })
  file_format: ExportFormat | null;

  @Column({ type: 'int', nullable: true })
  file_size_bytes: number | null;

  @Column({ type: 'text', nullable: true })
  error_message: string | null;

  @Column()
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;
}
