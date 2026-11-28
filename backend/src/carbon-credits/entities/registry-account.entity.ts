import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum RegistryType {
  VCS = 'vcs',
  GOLD_STANDARD = 'gold_standard',
  CDM = 'cdm',
  CAR = 'car',
  ACR = 'acr',
  PLAN_VIVO = 'plan_vivo',
  CUSTOM = 'custom',
}

export enum AccountStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  CLOSED = 'closed',
  PENDING_VERIFICATION = 'pending_verification',
}

@Entity('carbon_registry_accounts')
@Index(['organization_id', 'registry'])
@Index(['registry', 'account_id'], { unique: true })
@Index(['status'])
export class RegistryAccountEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({
    type: 'enum',
    enum: RegistryType,
  })
  registry: RegistryType;

  @Column({ length: 100 })
  account_id: string; // Registry-specific account ID

  @Column({ length: 200 })
  account_name: string;

  @Column({
    type: 'enum',
    enum: AccountStatus,
    default: AccountStatus.PENDING_VERIFICATION,
  })
  status: AccountStatus;

  @Column({ length: 200, nullable: true })
  account_holder_name: string;

  @Column({ length: 200, nullable: true })
  account_holder_email: string;

  @Column({ type: 'jsonb', nullable: true })
  api_credentials: {
    api_key_ref: string; // Reference to secret manager
    api_secret_ref: string;
    endpoint: string;
    rate_limit_rps: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  permissions: {
    can_transfer: boolean;
    can_retire: boolean;
    can_list: boolean;
    can_view_holdings: boolean;
    can_view_transactions: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  holdings: Array<{
    project_id: string;
    vintage: number;
    quantity_tco2e: number;
    status: 'issued' | 'held' | 'listed' | 'sold' | 'retired';
    last_updated: Date;
  }>;

  @Column({ nullable: true })
  last_sync_at: Date;

  @Column({ nullable: true })
  last_sync_error: string;

  @Column({ default: 0 })
  sync_failure_count: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}