import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('api_quotas')
@Index('UQ_api_quotas_org_key_pattern', [
  'organization_id',
  'api_key_id',
  'endpoint_pattern',
], { unique: true })
@Index('IDX_api_quotas_org', ['organization_id'])
@Index('IDX_api_quotas_reset', ['reset_at'])
export class ApiQuota {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid', { nullable: true })
  api_key_id: string | null;

  @Column({ length: 200 })
  endpoint_pattern: string;

  @Column({ type: 'int' })
  limit: number;

  @Column({ type: 'int' })
  window_seconds: number;

  @Column({ type: 'int', default: 0 })
  current_usage: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  reset_at: Date | null;

  @Column('simple-json', { default: '{}' })
  scope: Record<string, unknown>;

  @Column({ type: 'varchar', length: 40, default: 'hard' })
  enforcement: 'hard' | 'soft' | 'monitor';

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
