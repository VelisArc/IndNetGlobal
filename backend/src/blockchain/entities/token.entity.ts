import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { BlockchainNetwork } from './blockchain-network.entity';
import { SmartContract } from './smart-contract.entity';

export enum TokenType {
  FUNGIBLE = 'fungible',
  NON_FUNGIBLE = 'non_fungible',
  SEMI_FUNGIBLE = 'semi_fungible',
  SOULBOUND = 'soulbound',
}

export enum TokenStandard {
  ERC20 = 'erc20',
  ERC721 = 'erc721',
  ERC1155 = 'erc1155',
  ERC777 = 'erc777',
  ERC4626 = 'erc4626',
  CUSTOM = 'custom',
}

export enum TokenStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  DEPRECATED = 'deprecated',
  BURNED = 'burned',
}

@Entity('tokens')
@Index(['networkId', 'contractAddress'])
@Index(['organizationId', 'status'])
@Index(['symbol'])
@Index(['type'])
export class Token {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid')
  networkId: string;

  @ManyToOne(() => BlockchainNetwork)
  @JoinColumn({ name: 'networkId' })
  network: BlockchainNetwork;

  @Column('uuid', { nullable: true })
  contractId: string;

  @ManyToOne(() => SmartContract)
  @JoinColumn({ name: 'contractId' })
  contract: SmartContract;

  @Column('varchar', { length: 42 })
  contractAddress: string;

  @Column({ type: 'enum', enum: TokenType })
  type: TokenType;

  @Column({ type: 'enum', enum: TokenStandard })
  standard: TokenStandard;

  @Column({ type: 'enum', enum: TokenStatus, default: TokenStatus.ACTIVE })
  status: TokenStatus;

  @Column('varchar', { length: 100 })
  name: string;

  @Column('varchar', { length: 20 })
  symbol: string;

  @Column('int', { default: 18 })
  decimals: number;

  @Column('decimal', { precision: 30, scale: 0, default: 0 })
  totalSupply: string;

  @Column('decimal', { precision: 30, scale: 0, default: 0 })
  circulatingSupply: string;

  @Column('decimal', { precision: 30, scale: 0, default: 0 })
  maxSupply: string;

  @Column('boolean', { default: false })
  mintable: boolean;

  @Column('boolean', { default: false })
  burnable: boolean;

  @Column('boolean', { default: false })
  pausable: boolean;

  @Column('boolean', { default: false })
  hasVoting: boolean;

  @Column('boolean', { default: false })
  hasPermit: boolean;

  @Column('boolean', { default: false })
  hasFlashMint: boolean;

  @Column('jsonb', { nullable: true })
  metadata: TokenMetadata;

  @Column('jsonb', { nullable: true })
  royaltyInfo: RoyaltyInfo;

  @Column('jsonb', { nullable: true })
  bridges: BridgeConfig[];

  @Column('jsonb', { nullable: true })
  priceFeeds: PriceFeedConfig[];

  @Column('decimal', { precision: 20, scale: 10, default: 0 })
  currentPriceUsd: string;

  @Column('decimal', { precision: 20, scale: 10, default: 0 })
  priceChange24h: string;

  @Column('decimal', { precision: 20, scale: 10, default: 0 })
  marketCap: string;

  @Column('decimal', { precision: 20, scale: 10, default: 0 })
  volume24h: string;

  @Column('timestamp', { nullable: true })
  lastPriceUpdate: Date;

  @Column('int', { default: 0 })
  holderCount: number;

  @Column('int', { default: 0 })
  transferCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface TokenMetadata {
  description?: string;
  image?: string;
  externalUrl?: string;
  animationUrl?: string;
  attributes?: TokenAttribute[];
  properties?: Record<string, any>;
  collection?: CollectionMetadata;
  assetReference?: {
    assetType: string;
    assetId: string;
    organizationId: string;
    legalOwner: string;
    custodian?: string;
    jurisdiction: string;
    legalFramework: string;
    externalUrl?: string;
  };
}

export interface TokenAttribute {
  traitType: string;
  value: string | number;
  displayType?: 'string' | 'number' | 'date' | 'boost_percentage' | 'boost_number';
  maxValue?: number;
}

export interface CollectionMetadata {
  name: string;
  description: string;
  image: string;
  externalUrl: string;
  sellerFeeBasisPoints: number;
  feeRecipient: string;
  category: string;
  tags: string[];
}

export interface RoyaltyInfo {
  receiver: string;
  feeNumerator: number;
  feeDenominator: number;
}

export interface BridgeConfig {
  networkId: string;
  bridgeContract: string;
  tokenAddress: string;
  minAmount: string;
  maxAmount: string;
  fee: string;
  estimatedTime: number;
}

export interface PriceFeedConfig {
  source: string;
  feedId: string;
  updateFrequency: number;
  deviationThreshold: number;
}
