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

export enum TokenType {
  UTILITY = 'utility',
  SECURITY = 'security',
  GOVERNANCE = 'governance',
  ASSET_BACKED = 'asset_backed',
  STABLECOIN = 'stablecoin',
  NFT = 'nft',
}

export enum TokenStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  RETIRED = 'retired',
  BURNED = 'burned',
}

export enum TokenStandard {
  ERC20 = 'erc20',
  ERC721 = 'erc721',
  ERC1155 = 'erc1155',
  BEP20 = 'bep20',
  SPL = 'spl',
  NATIVE = 'native',
}

@Entity('blockchain_tokens')
@Index(['organization_id', 'status'])
@Index(['token_type'])
@Index(['blockchain_network'])
@Index(['created_at'])
export class BlockchainToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'varchar' })
  symbol: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: TokenType })
  token_type: TokenType;

  @Column({ type: 'enum', enum: TokenStatus, default: TokenStatus.DRAFT })
  status: TokenStatus;

  @Column({ type: 'enum', enum: TokenStandard })
  token_standard: TokenStandard;

  @Column({ type: 'varchar', nullable: true })
  blockchain_network: string;

  @Column({ type: 'varchar', nullable: true })
  contract_address: string;

  @Column({ type: 'varchar', nullable: true })
  transaction_hash: string;

  @Column({ type: 'decimal', precision: 40, scale: 18, default: 0 })
  total_supply: number;

  @Column({ type: 'decimal', precision: 40, scale: 18, default: 0 })
  circulating_supply: number;

  @Column({ type: 'integer', default: 18 })
  decimals: number;

  @Column({ type: 'jsonb', default: {} })
  metadata: any;

  @Column({ type: 'jsonb', default: [] })
  roles: any[];

  @Column({ type: 'jsonb', default: {} })
  permissions: any;

  @Column({ type: 'jsonb', nullable: true })
  tokenomics: any;

  @Column({ type: 'text', nullable: true })
  audit_report_url: string;

  @Column({ type: 'integer', default: 0 })
  holder_count: number;

  @Column({ type: 'decimal', precision: 40, scale: 18, default: 0 })
  market_cap_usd: number;

  @Column({ type: 'decimal', precision: 40, scale: 18, default: 0 })
  price_usd: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  deployed_at: Date;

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

@Entity('token_transfers')
@Index(['organization_id', 'token_id'])
@Index(['from_address'])
@Index(['to_address'])
@Index(['created_at'])
export class TokenTransfer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  token_id: string;

  @Column({ type: 'varchar' })
  from_address: string;

  @Column({ type: 'varchar' })
  to_address: string;

  @Column({ type: 'decimal', precision: 40, scale: 18 })
  amount: number;

  @Column({ type: 'varchar', nullable: true })
  transaction_hash: string;

  @Column({ type: 'varchar', nullable: true })
  block_number: string;

  @Column({ type: 'text', nullable: true })
  transfer_type: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: any;

  @Column({ type: 'timestamp with time zone', nullable: true })
  confirmed_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
