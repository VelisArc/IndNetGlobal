import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

export const AccessAction = {
  READ: 'read',
  WRITE: 'write',
  DELETE: 'delete',
  ROTATE: 'rotate',
  CREATE: 'create',
} as const;
export type AccessAction = (typeof AccessAction)[keyof typeof AccessAction];

@Entity('key_vault_access_logs')
@Index(['organizationId', 'action', 'createdAt'])
@Index(['organizationId', 'keyId'])
@Index(['organizationId', 'secretId'])
export class AccessLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'user_id' })
  userId!: string;

  @Column({ name: 'action', length: 20 })
  action!: AccessAction;

  @Column({ name: 'key_id', nullable: true })
  keyId?: string | null;

  @Column({ name: 'secret_id', nullable: true })
  secretId?: string | null;

  @Column({ name: 'version_id', nullable: true })
  versionId?: string | null;

  @Column({ name: 'ip_address', length: 45, nullable: true })
  ipAddress?: string | null;

  @Column({ name: 'user_agent', type: 'text', nullable: true })
  userAgent?: string | null;

  @Column({ name: 'success', default: true })
  success!: boolean;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
