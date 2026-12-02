import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
} from 'typeorm';

@Entity('analytics_dashboard_templates')
@Index(['organization_id', 'is_active'])
@Index(['category'])
@Index(['name'], { unique: true })
export class DashboardTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  @Index()
  category: string;

  @Column({ type: 'jsonb', default: {} })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', default: [] })
  widget_templates: Array<{
    type: string;
    title: string;
    position: { x: number; y: number };
    configuration: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', default: [] })
  data_source_templates: Array<{
    type: string;
    query_template: string;
    parameters: string[];
  }>;

  @Column({ default: 1 })
  version: number;

  @Column({ default: false })
  is_public: boolean;

  @Column({ type: 'simple-array', nullable: true })
  tags: string[];

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by: string;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}