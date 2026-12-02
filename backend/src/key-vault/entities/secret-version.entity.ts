import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
} from 'typeorm';
import { Secret } from './secret.entity';

export const SecretVersionStatus = {
  CURRENT: 'current',
  PREVIOUS: 'previous',
  REVOKED: 'revoked',
} as const;
export type SecretVersionStatus = (typeof SecretVersionStatus)[keyof typeof SecretVersionStatus];

@Entity('key_vault_secret_versions')
@Index(['organizationId', 'secretId', 'versionNumber'], { unique: true })
@Index(['organizationId', 'status'])
export class SecretVersion {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @ManyToOne(() => Secret)
  @JoinColumn({ name: 'secret_id' })
  secret!: Secret;

  @Column({ name: 'secret_id' })
  secretId!: string;

  @Column({ name: 'version_number' })
  versionNumber!: number;

  @Column()
  encryptedValue!: string;

  @Column({ name: 'encryption_key_ref', length: 100 })
  encryptionKeyRef!: string;

  @Column('simple-enum', {
    enum: ['current', 'previous', 'revoked'],
    default: 'previous',
  })
  status!: SecretVersionStatus;

  @Column({ name: 'created_by' })
  createdBy!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
