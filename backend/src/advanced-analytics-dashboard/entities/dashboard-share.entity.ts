import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
  Unique,
} from 'typeorm';

@Entity('analytics_dashboard_shares')
@Unique(['dashboard_id', 'user_id', 'organization_id'])
@Index(['organization_id'])
@Index(['user_id'])
@Index(['permission'])
export class DashboardShare {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  dashboard_id: string;

  @Column({ type: 'uuid' })
  @Index()
  user_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  shared_by: string;

  @Column({
    type: 'enum',
    enum: ['view', 'edit', 'admin'],
  })
  permission: string;

  @Column({ default: true })
  is_active: boolean;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}