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

export enum TokenStandard {
  ERC20 = 'erc20',
  ERC721 = 'erc721',
  ERC1155 = 'erc1155',
  ERC3643 = 'erc3643',
  ERC4626 = 'erc4626',
  ERC777 = 'erc777',
  SPL = 'spl',
  CUSTOM = 'custom',
}

export enum TokenStatus {
  DRAFT = 'draft',
  MINTING = 'minting',
  MINTED = 'minted',
  BURNING = 'burning',
  BURNED = 'burned',
  TRANSFERRING = 'transferring',
  FROZEN = 'frozen',
  REVOKED = 'revoked',
}

@Entity('tokens')
@Index(['traceabilityId', 'status'])
@Index(['organizationId', 'status'])
@Index(['contractAddress', 'tokenId'], { unique: true })
@Index(['ownerAddress'])
export class Token {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  traceabilityId: string;

  @ManyToOne(() => BlockchainTraceability, (t) => t.tokens, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'traceability_id' })
  traceability: BlockchainTraceability;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 42 })
  contractAddress: string;

  @Column({ length: 100, nullable: true })
  tokenId: string;

  @Column({
    type: 'simple-enum',
    enum: TokenStandard,
    default: TokenStandard.ERC1155,
  })
  standard: TokenStandard;

  @Column({
    type: 'simple-enum',
    enum: TokenStatus,
    default: TokenStatus.DRAFT,
  })
  status: TokenStatus;

  @Column({ length: 42, nullable: true })
  ownerAddress: string;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    name: string;
    description: string;
    image: string | null;
    externalUrl: string | null;
    animationUrl: string | null;
    youtubeUrl: string | null;
    attributes: Array<{ traitType: string; value: string | number; displayType?: string }>;
    properties: Record<string, unknown>;
    creators: Array<{ address: string; share: number }>;
    collection: { name: string; family: string } | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  supply: {
    total: string;
    minted: string;
    burned: string;
    circulating: string;
    maxSupply: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  royalty: {
    receiver: string;
    feeNumerator: number;
    feeDenominator: number;
    standard: 'EIP2981' | 'custom';
  };

  @Column({ type: 'simple-json', default: '{}' })
  permissions: {
    mintable: boolean;
    burnable: boolean;
    pausable: boolean;
    freezable: boolean;
    transferable: boolean;
    approvalRequired: boolean;
    whitelistEnabled: boolean;
    whitelist: string[];
    blacklist: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  lifecycle: {
    mintedAt: string | null;
    mintTxHash: string | null;
    lastTransferAt: string | null;
    lastTransferTxHash: string | null;
    transferCount: number;
    frozenAt: string | null;
    frozenBy: string | null;
    burnAt: string | null;
    burnTxHash: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  pricing: {
    currency: string | null;
    price: string | null;
    listingPrice: string | null;
    lastSalePrice: string | null;
    lastSaleAt: string | null;
    totalVolume: string;
    floorPrice: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  compliance: {
    kycRequired: boolean;
    kycVerified: boolean;
    amlChecked: boolean;
    jurisdiction: string[];
    restrictions: string[];
    accreditedOnly: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  analytics: {
    views: number;
    favorites: number;
    offers: number;
    sales: number;
    averageHoldTime: number;
    volatility: number;
    liquidityScore: number;
  };

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}