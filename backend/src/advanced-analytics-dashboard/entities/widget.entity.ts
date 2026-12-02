import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
} from 'typeorm';

@Entity('analytics_widgets')
@Index(['organization_id'])
@Index(['dashboard_id'])
@Index(['type'])
export class Widget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  dashboard_id: string;

  @Column({ length: 100 })
  @Index()
  type: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', default: {} })
  configuration: Record<string, any>;

  @Column({
    type: 'jsonb',
    default: { x: 0, y: 0, w: 4, h: 3 },
  })
  position: {
    x: number;
    y: number;
    w: number;
    h: number;
    min_w?: number;
    min_h?: number;
    max_w?: number;
    max_h?: number;
  };

  @Column({ type: 'uuid', nullable: true })
  data_source_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by: string;

  @Column({ default: 0 })
  refresh_interval: number;

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'jsonb', nullable: true })
  query_params: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}