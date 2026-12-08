import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PQC_ALGORITHM = [
  'ml-kem-512',
  'ml-kem-768',
  'ml-kem-1024',
  'ml-dsa-44',
  'ml-dsa-65',
  'ml-dsa-87',
  'sphincs-plus-sha256-128f',
  'sphincs-plus-shake-128f',
  'falcon-512',
  'falcon-1024',
] as const;
export type PqcAlgorithm = (typeof PQC_ALGORITHM)[number];

export const PQC_KEY_STATUS = [
  'generated',
  'active',
  'rotated',
  'revoked',
  'expired',
] as const;
export type PqcKeyStatus = (typeof PQC_KEY_STATUS)[number];

export const PQC_OPERATION = [
  'keygen',
  'encapsulate',
  'decapsulate',
  'sign',
  'verify',
  'rotate',
] as const;
export type PqcOperation = (typeof PQC_OPERATION)[number];

export interface PqcKeyMaterial {
  public_key: string;
  private_key?: string;
  shared_secret?: string;
  key_size_bits: number;
}

export interface PqcOperationLog {
  operation: PqcOperation;
  algorithm: PqcAlgorithm;
  timestamp: string;
  duration_ms: number;
  success: boolean;
  details?: Record<string, unknown>;
}

@Entity('pqc_keys')
@Index('IDX_pqc_keys_org_status', ['organization_id', 'status'])
@Index('IDX_pqc_keys_org_algorithm', ['organization_id', 'algorithm'])
export class PqcKey {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  key_label: string;

  @Column({ type: 'varchar', length: 64 })
  algorithm: PqcAlgorithm;

  @Column({ type: 'varchar', length: 24, default: 'generated' })
  status: PqcKeyStatus;

  @Column({ type: 'simple-json', default: '{}' })
  key_material: PqcKeyMaterial;

  @Column({ type: 'simple-json', default: '[]' })
  operation_log: PqcOperationLog[];

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  security_strength_bits: number;

  @Column({ type: 'boolean', default: false })
  is_primary: boolean;

  @Column({ type: Date, nullable: true })
  rotated_at: string | null;

  @Column({ type: Date, nullable: true })
  revoked_at: string | null;

  @Column({ type: Date, nullable: true })
  expires_at: string | null;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
