import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('analytics_reports')
@Index(['organization_id', 'type'])
@Index('IDX_analytics_report_definition_history', ['organization_id', 'definition_id', 'created_at'])
export class Report {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid', { nullable: true })
  definition_id: string | null;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 100 })
  type: string; // procurement, inventory, financial, supplier, sales

  @Column({ type: 'simple-json' })
  parameters: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  data: any;

  @Column({ length: 100, nullable: true })
  format: string;

  @Column({ length: 50, default: 'generated' })
  status: string;

  @Column({ nullable: true })
  generated_by: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('analytics_dashboards')
@Index(['organization_id'])
export class Dashboard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'simple-json' })
  widgets: any[];

  @Column({ default: true })
  is_default: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('analytics_kpis')
@Index(['organization_id'])
export class KPI {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 100 })
  metric: string;

  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  value: number;

  @Column('decimal', { precision: 10, scale: 2, nullable: true })
  previous_value: number;

  @Column({ length: 20, nullable: true })
  trend: string; // up, down, stable

  @Column({ length: 100, nullable: true })
  unit: string;

  @CreateDateColumn()
  created_at: Date;
}
