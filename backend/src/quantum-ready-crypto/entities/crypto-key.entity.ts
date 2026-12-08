import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum KeyType {
  SYMMETRIC = 'symmetric',
  ASYMMETRIC = 'asymmetric',
  HYBRID = 'hybrid',
  QUANTUM_RESISTANT = 'quantum_resistant',
  HASH = 'hash',
}

export enum KeyAlgorithm {
  RSA = 'rsa',
  ECDSA = 'ecdsa',
  AES = 'aes',
  CHACHA20 = 'chacha20',
  KYBER = 'kyber',
  DILITHIUM = 'dilithium',
  SPHINCS = 'sphincs',
  FALCON = 'falcon',
  CLASSIC_MCELIECE = 'classic_mceliece',
  BIKE = 'bike',
}

export enum KeyStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  REVOKED = 'revoked',
  EXPIRED = 'expired',
  DRAFT = 'draft',
  COMPROMISED = 'compromised',
}

export enum KeyUsage {
  ENCRYPTION = 'encryption',
  DECRYPTION = 'decryption',
  SIGNING = 'signing',
  VERIFICATION = 'verification',
  KEY_EXCHANGE = 'key_exchange',
  AUTHENTICATION = 'authentication',
}

@Entity('quantum_crypto_keys')
@Index(['organization_id', 'status'])
@Index(['key_type'])
@Index(['algorithm'])
@Index(['created_at'])
export class QuantumCryptoKey {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  key_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: KeyType })
  key_type: KeyType;

  @Column({ type: 'enum', enum: KeyAlgorithm })
  algorithm: KeyAlgorithm;

  @Column({ type: 'enum', enum: KeyStatus, default: KeyStatus.DRAFT })
  status: KeyStatus;

  @Column({ type: 'enum', enum: KeyUsage, array: true })
  key_usage: KeyUsage[];

  @Column({ type: 'integer', default: 2048 })
  key_size: number;

  @Column({ type: 'text', nullable: true })
  public_key: string;

  @Column({ type: 'text', nullable: true })
  private_key: string;

  @Column({ type: 'text', nullable: true })
  secret_key: string;

  @Column({ type: 'jsonb', default: {} })
  key_metadata: any;

  @Column({ type: 'jsonb', default: [] })
  certificates: any[];

  @Column({ type: 'timestamp with time zone', nullable: true })
  created_at_key: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  expires_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  revoked_at: Date;

  @Column({ type: 'text', nullable: true })
  revocation_reason: string;

  @Column({ type: 'text', nullable: true })
  rotated_from_key_id: string;

  @Column({ type: 'uuid', nullable: true })
  rotated_to_key_id: string;

  @Column({ type: 'boolean', default: true })
  is_quantum_resistant: boolean;

  @Column({ type: 'integer', default: 0 })
  usage_count: number;

  @Column({ type: 'integer', default: 0 })
  max_usage_count: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('crypto_operations')
@Index(['organization_id', 'key_id'])
@Index(['operation_type'])
@Index(['created_at'])
export class CryptoOperation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  key_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @Column({ type: 'varchar' })
  operation_type: string;

  @Column({ type: 'text', nullable: true })
  input_data_hash: string;

  @Column({ type: 'text', nullable: true })
  output_data_hash: string;

  @Column({ type: 'jsonb', default: {} })
  operation_params: any;

  @Column({ type: 'integer', default: 0 })
  duration_ms: number;

  @Column({ type: 'boolean', default: false })
  success: boolean;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @CreateDateColumn()
  created_at: Date;
}
