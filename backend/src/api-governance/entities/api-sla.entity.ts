import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('api_slas')
@Index('UQ_api_slas_org_pattern', ['organization_id', 'endpoint_pattern'], {
  unique: true,
})
@Index('IDX_api_slas_org', ['organization_id'])
export class ApiSla {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  endpoint_pattern: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: '99.90' })
  target_uptime_pct: number;

  @Column({ type: 'int', default: 200 })
  target_response_ms: number;

  @Column({ type: 'int', default: 300 })
  evaluation_window_seconds: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: '0.00' })
  measured_uptime_pct: number;

  @Column({ type: 'int', default: 0 })
  measured_avg_response_ms: number;

  @Column({ type: 'boolean', default: false })
  breach: boolean;

  @Column('simple-json', { default: '{}' })
  breach_window: Record<string, unknown>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  evaluated_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
