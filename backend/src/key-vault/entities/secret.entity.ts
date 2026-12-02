import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export const SecretType = {
  DATABASE_PASSWORD: 'database_password',
  API_KEY: 'api_key',
  CERTIFICATE: 'certificate',
  TOKEN: 'token',
  CONNECTION_STRING: 'connection_string',
  ENCRYPTION_KEY: 'encryption_key',
} as const;
export type SecretType = (typeof SecretType)[keyof typeof SecretType];

export const SecretStatus = {
  ACTIVE: 'active',
  DISABLED: 'disabled',
  ARCHIVED: 'archived',
} as const;
export type SecretStatus = (typeof SecretStatus)[keyof typeof SecretStatus];

@Entity('key_vault_secrets')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'secretName'], { unique: true })
@Index(['organizationId', 'secretType'])
export class Secret {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'secret_name' })
  secretName!: string;

  @Column('simple-enum', {
    enum: ['database_password', 'api_key', 'certificate', 'token', 'connection_string', 'encryption_key'],
    default: 'api_key',
  })
  secretType!: SecretType;

  @Column({ name: 'current_version_id', nullable: true })
  currentVersionId?: string | null;

  @Column('simple-enum', {
    enum: ['active', 'disabled', 'archived'],
    default: 'active',
  })
  status!: SecretStatus;

  @Column({ name: 'description', type: 'text', nullable: true })
  description?: string | null;

  @Column({ name: 'created_by' })
  createdBy!: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
