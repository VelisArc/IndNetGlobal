import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export const KeyStatus = {
  ACTIVE: 'active',
  RETIRED: 'retired',
  DISABLED: 'disabled',
  PENDING_ROTATION: 'pending_rotation',
} as const;
export type KeyStatus = (typeof KeyStatus)[keyof typeof KeyStatus];

export const KeyAlgorithm = {
  AES_256_GCM: 'AES-256-GCM',
} as const;
export type KeyAlgorithm = (typeof KeyAlgorithm)[keyof typeof KeyAlgorithm];

@Entity('key_vault_keys')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'keyName'], { unique: true })
export class EncryptionKey {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'key_name' })
  keyName!: string;

  @Column('simple-enum', {
    enum: ['AES-256-GCM'],
    default: 'AES-256-GCM',
  })
  algorithm!: KeyAlgorithm;

  @Column()
  wrappedKeyMaterial!: string;

  @Column({ name: 'key_encryption_key_ref', length: 100 })
  keyEncryptionKeyRef!: string;

  @Column('simple-enum', {
    enum: ['active', 'retired', 'disabled', 'pending_rotation'],
    default: 'active',
  })
  status!: KeyStatus;

  @Column({ name: 'rotated_at', type: Date, nullable: true })
  rotatedAt?: Date | null;

  @Column({ name: 'retired_at', type: Date, nullable: true })
  retiredAt?: Date | null;

  @Column({ name: 'created_by' })
  createdBy!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
