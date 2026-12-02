import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
} from 'typeorm';

@Entity('analytics_snapshots')
@Index(['organization_id'])
@Index(['dashboard_id'])
@Index(['name'])
@Index(['expires_at'])
export class AnalyticsSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  dashboard_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 64 })
  @Index()
  data_hash: string;

  @Column({ type: 'jsonb' })
  snapshot_data: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by: string;

  @Column({ default: 1 })
  size_bytes: number;

  @Column({ default: false })
  is_favorite: boolean;

  @Column({ type: 'simple-array', nullable: true })
  tags: string[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}