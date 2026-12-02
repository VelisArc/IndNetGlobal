import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
  OneToMany,
  RelationId,
} from 'typeorm';

@Entity('analytics_dashboards')
@Index(['organization_id'])
@Index(['is_favorite'])
@Index(['name'])
export class Dashboard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  template_id: string;

  @Column({ type: 'uuid', nullable: true })
  @RelationId((dashboard: Dashboard) => dashboard.template_id)
  template_id_rel: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', default: {} })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', default: { grid_size: 12, padding: 16 } })
  layout: {
    grid_size: number;
    padding: number;
    breakPoints?: Array<{ key: string; points: number }>;
  };

  @Column({ default: 1 })
  version: number;

  @Column({ default: false })
  is_favorite: boolean;

  @Column({ type: 'simple-array', nullable: true })
  tags: string[];

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  last_modified_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}