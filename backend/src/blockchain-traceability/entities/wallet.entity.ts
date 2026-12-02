import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { BlockchainTraceability } from './blockchain-traceability.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum WalletType {
  EOA = 'eoa',
  SMART_CONTRACT = 'smart_contract',
  MULTISIG = 'multisig',
  MPC = 'mpc',
  HARDWARE = 'hardware',
  CUSTODIAL = 'custodial',
  AA = 'account_abstraction',
  CUSTOM = 'custom',
}

export enum WalletStatus {
  CREATING = 'creating',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  FROZEN = 'frozen',
  COMPROMISED = 'compromised',
  RECOVERING = 'recovering',
  DELETED = 'deleted',
}

@Entity('wallets')
@Index(['traceabilityId', 'status'])
@Index(['organizationId', 'status'])
@Index(['address'], { unique: true })
@Index(['userId'])
export class Wallet {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  traceabilityId: string;

  @ManyToOne(() => BlockchainTraceability, (t) => t.wallets, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'traceability_id' })
  traceability: BlockchainTraceability;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ length: 42, unique: true })
  address: string;

  @Column({
    type: 'simple-enum',
    enum: WalletType,
    default: WalletType.EOA,
  })
  type: WalletType;

  @Column({
    type: 'simple-enum',
    enum: WalletStatus,
    default: WalletStatus.CREATING,
  })
  status: WalletStatus;

  @Column({ type: 'simple-json', default: '{}' })
  configuration: {
    chainId: number;
    derivationPath: string | null;
    threshold: number | null;
    owners: string[] | null;
    modules: Array<{ name: string; address: string; config: Record<string, unknown> }> | null;
    entryPoint: string | null;
    factory: string | null;
    salt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  security: {
    encrypted: boolean;
    encryptionMethod: string | null;
    kmsKeyId: string | null;
    hsmEnabled: boolean;
    backupEnabled: boolean;
    backupLocation: string | null;
    recoveryEnabled: boolean;
    recoveryConfig: Record<string, unknown> | null;
    mfaEnabled: boolean;
    mfaConfig: Record<string, unknown> | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  balances: Array<{
    tokenAddress: string | null;
    tokenId: string | null;
    symbol: string;
    decimals: number;
    balance: string;
    usdValue: number | null;
    lastUpdatedAt: string;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  activity: {
    totalTransactions: number;
    totalSent: string;
    totalReceived: string;
    firstTxAt: string | null;
    lastTxAt: string | null;
    uniqueCounterparties: number;
    gasSpent: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  permissions: {
    allowedTokens: string[];
    deniedTokens: string[];
    allowedContracts: string[];
    deniedContracts: string[];
    spendingLimits: Array<{ token: string; dailyLimit: string; monthlyLimit: string }>;
    velocityLimits: Array<{ period: string; maxTx: number; maxVolume: string }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  compliance: {
    kycVerified: boolean;
    kycLevel: string | null;
    amlScore: number | null;
    sanctionsScreened: boolean;
    pepChecked: boolean;
    jurisdiction: string[];
    riskRating: 'low' | 'medium' | 'high' | 'critical';
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}