import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const API_USAGE_OUTCOME = ['success', 'client_error', 'server_error', 'rate_limited'] as const;

export type ApiUsageOutcome = (typeof API_USAGE_OUTCOME)[number];

@Entity('api_usage_logs')
@Index('IDX_api_usage_org_time', ['organization_id', 'created_at'])
@Index('IDX_api_usage_key', ['api_key_id'])
@Index('IDX_api_usage_endpoint', ['endpoint', 'created_at'])
@Index('IDX_api_usage_outcome', ['outcome'])
export class ApiUsageLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid', { nullable: true })
  api_key_id: string | null;

  @Column({ length: 200 })
  endpoint: string;

  @Column({ length: 10 })
  method: string;

  @Column({ type: 'int' })
  status_code: number;

  @Column({ type: 'int' })
  response_time_ms: number;

  @Column({
    type: 'varchar',
    length: 20,
  })
  outcome: ApiUsageOutcome;

  @Column('simple-json', { default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn()
  created_at: Date;
}
