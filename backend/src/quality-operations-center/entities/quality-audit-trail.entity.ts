import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Index('IDX_quality_audit_org_timestamp', ['organization_id', 'timestamp'])
@Index('IDX_quality_audit_user', ['user_id'])
@Index('IDX_quality_audit_resource', ['resource_type', 'resource_id'])
@Entity('quality_audit_trail')
export class QualityAuditTrail {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  resource_type: string;

  @Column()
  resource_id: string;

  @Column()
  user_id: string;

  @Column({ length: 200, default: '' })
  user_name: string;

  @Column({ length: 50 })
  action: string;

  @Column({ type: 'simple-json', default: '{}' })
  change_details: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  before_state: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  after_state: Record<string, unknown>;

  @Column({ type: 'date', nullable: true })
  timestamp: Date | null;

  @Column({ length: 100, default: 'system' })
  source: string;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn()
  created_at: Date;
}