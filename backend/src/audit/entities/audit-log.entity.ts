import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  DeleteDateColumn,
} from 'typeorm';

@Entity('audit_logs')
@Index('IDX_audit_org_time_id', ['organization_id', 'created_at', 'id'])
@Index(['organization_id', 'action'])
@Index(['organization_id', 'resource_type', 'resource_id'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ nullable: true })
  actor_user_id: string;

  @Column({ length: 100 })
  action: string;

  @Column({ length: 100 })
  resource_type: string;

  @Column()
  resource_id: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  ip_address: string;

  @Column({ nullable: true })
  user_agent: string;

  @CreateDateColumn()
  created_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}
