import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('rate_limit_snapshots')
@Index('IDX_rl_policy_name', ['policy_name'])
@Index('IDX_rl_client', ['client_ip', 'user_id', 'organization_id'])
@Index('IDX_rl_created', ['created_at'])
export class RateLimitSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200 })
  policy_name: string;

  @Column({ length: 45, nullable: true })
  client_ip: string | null;

  @Column({ length: 36, nullable: true })
  user_id: string | null;

  @Column({ length: 36, nullable: true })
  organization_id: string | null;

  @Column({ type: 'int' })
  requests_count: number;

  @Column({ type: 'int' })
  remaining_count: number;

  @Column()
  window_start: Date;

  @Column()
  window_end: Date;

  @Column({ default: 0 })
  is_limited: boolean;

  @Column({ nullable: true })
  limited_at: Date | null;

  @Column({ length: 20, nullable: true })
  scope: 'user' | 'ip' | 'organization' | 'global';

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}