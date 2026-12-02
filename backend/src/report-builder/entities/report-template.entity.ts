import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ReportCategory =
  | 'sales'
  | 'procurement'
  | 'inventory'
  | 'finance'
  | 'supply-chain'
  | 'quality'
  | 'hr'
  | 'custom';
export type ReportStatus = 'draft' | 'active' | 'archived';
export type ChartType = 'none' | 'bar' | 'line' | 'pie' | 'table' | 'gauge';
export type ExportFormat = 'pdf' | 'excel' | 'csv';

@Entity('report_templates')
@Index(['organization_id', 'category'])
@Index(['organization_id', 'status'])
@Index(['created_by'])
export class ReportTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'enum', enum: ['sales', 'procurement', 'inventory', 'finance', 'supply-chain', 'quality', 'hr', 'custom'], default: 'custom' })
  category: ReportCategory;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  query_config: Record<string, any> | null;

  @Column({ type: 'enum', enum: ['none', 'bar', 'line', 'pie', 'table', 'gauge'], default: 'table' })
  chart_type: ChartType;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  chart_config: Record<string, any> | null;

  @Column({ type: 'jsonb', nullable: true, default: '["pdf", "excel", "csv"]' })
  export_formats: ExportFormat[];

  @Column({ type: 'enum', enum: ['draft', 'active', 'archived'], default: 'active' })
  status: ReportStatus;

  @Column({ default: false })
  is_public: boolean;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
