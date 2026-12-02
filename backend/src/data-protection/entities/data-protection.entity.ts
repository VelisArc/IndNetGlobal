import {
  Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index,
} from 'typeorm';
import type { MaskStrategy, PiiKind } from '../data-protection-math.util';

@Entity('masking_policies')
@Index(['organization_id', 'field_name'], { unique: true })
@Index(['organization_id', 'enabled'])
export class MaskingPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 255 })
  field_name: string;

  @Column({ type: 'varchar', length: 20 })
  pii_kind: PiiKind;

  @Column({ type: 'varchar', length: 20 })
  strategy: MaskStrategy;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('token_mappings')
@Index(['organization_id', 'token'], { unique: true })
@Index(['organization_id', 'fingerprint'])
export class TokenMapping {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'varchar', length: 80 })
  token: string;

  @Column({ type: 'varchar', length: 64 })
  fingerprint: string;

  @Column({ type: 'text' })
  encrypted_value: string;

  @Column({ type: 'varchar', length: 32 })
  iv: string;

  @Column({ type: 'varchar', length: 32 })
  auth_tag: string;

  @Column({ type: 'uuid', nullable: true })
  policy_id: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('masking_runs')
@Index(['organization_id', 'created_at'])
export class MaskingRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'int', default: 0 })
  records_processed: number;

  @Column({ type: 'int', default: 0 })
  fields_protected: number;

  @Column({ type: 'int', default: 0 })
  tokens_created: number;

  @Column({ type: 'varchar', length: 64, nullable: true })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('protection_events')
@Index(['organization_id', 'created_at'])
export class ProtectionEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'varchar', length: 80 })
  action: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  actor_user_id: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;
}
