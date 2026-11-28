import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { SmartContractEntity } from './smart-contract.entity';

export enum TokenStandard {
  ERC20 = 'ERC20',
  ERC721 = 'ERC721',
  ERC1155 = 'ERC1155',
  ERC3643 = 'ERC3643', // T-REX for security tokens
  ERC4626 = 'ERC4626', // Tokenized vaults
  CUSTOM = 'CUSTOM',
}

export enum TokenType {
  UTILITY = 'utility',
  SECURITY = 'security',
  GOVERNANCE = 'governance',
  REWARD = 'reward',
  CARBON_CREDIT = 'carbon_credit',
  PRODUCT_NFT = 'product_nft', // NFT representing a physical product
  BATCH_NFT = 'batch_nft', // NFT representing a production batch
  SHIPMENT_NFT = 'shipment_nft', // NFT representing a shipment
  WAREHOUSE_RECEIPT = 'warehouse_receipt', // Tokenized warehouse receipt
  INVOICE_FACTORING = 'invoice_factoring', // Tokenized invoice
  SUPPLY_CHAIN_FINANCE = 'supply_chain_finance',
}

export enum TokenStatus {
  ACTIVE = 'active',
  BURNED = 'burned',
  FROZEN = 'frozen',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
}

@Entity('blockchain_tokens')
@Index(['contract_address', 'token_id'], { unique: true })
@Index(['organization_id', 'type'])
@Index(['owner_address'])
@Index(['status'])
export class TokenEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  contract_id: string;

  @ManyToOne(() => SmartContractEntity, { nullable: true })
  @JoinColumn({ name: 'contract_id' })
  contract: SmartContractEntity;

  @Column({ length: 66 })
  contract_address: string;

  @Column({ length: 100 })
  network: string;

  @Column({
    type: 'enum',
    enum: TokenStandard,
  })
  standard: TokenStandard;

  @Column({
    type: 'enum',
    enum: TokenType,
  })
  type: TokenType;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 20 })
  symbol: string;

  @Column({ length: 100, nullable: true })
  token_id: string; // For ERC721/ERC1155 (can be numeric or string)

  @Column({ type: 'numeric', precision: 78, scale: 0, default: 0 })
  amount: string; // For ERC20/ERC1155 (stored as string for large numbers)

  @Column({ default: 18 })
  decimals: number;

  @Column({ length: 66, nullable: true })
  owner_address: string; // Current owner

  @Column({ length: 66, nullable: true })
  creator_address: string; // Original minter/creator

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    description?: string;
    image?: string;
    external_url?: string;
    attributes?: Array<{ trait_type: string; value: any }>;
    properties?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  supply_chain_data: {
    product_id?: string;
    batch_id?: string;
    shipment_id?: string;
    purchase_order_id?: string;
    trace_ids?: string[];
    certifications?: Array<{ type: string; issuer: string; issued_at: Date; expires_at?: Date }>;
    carbon_footprint_kg_co2e?: number;
    recycled_content_percent?: number;
    fair_trade_certified?: boolean;
    organic_certified?: boolean;
  };

  @Column({
    type: 'enum',
    enum: TokenStatus,
    default: TokenStatus.ACTIVE,
  })
  status: TokenStatus;

  @Column({ nullable: true })
  minted_at: Date;

  @Column({ nullable: true })
  mint_tx_hash: string;

  @Column({ nullable: true })
  burned_at: Date;

  @Column({ nullable: true })
  burn_tx_hash: string;

  @Column({ type: 'jsonb', nullable: true })
  transfer_history: Array<{
    from: string;
    to: string;
    amount: string;
    tx_hash: string;
    block_number: number;
    timestamp: Date;
    reason?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  royalty_config: {
    receiver: string;
    numerator: number; // Basis points (e.g., 250 = 2.5%)
    denominator: number; // 10000
  };

  @Column({ type: 'jsonb', nullable: true })
  access_control: {
    can_transfer: boolean;
    can_burn: boolean;
    can_mint: boolean;
    allowed_operators: string[];
    whitelist_enabled: boolean;
    blacklist_enabled: boolean;
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}