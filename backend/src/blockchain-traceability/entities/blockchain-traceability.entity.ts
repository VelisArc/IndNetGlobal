import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { BlockchainTransaction } from './blockchain-transaction.entity';
import { SmartContract } from './smart-contract.entity';
import { Token } from './token.entity';
import { Wallet } from './wallet.entity';

export enum BlockchainNetwork {
  ETHEREUM = 'ethereum',
  POLYGON = 'polygon',
  BSC = 'bsc',
  ARBITRUM = 'arbitrum',
  OPTIMISM = 'optimism',
  BASE = 'base',
  AVALANCHE = 'avalanche',
  FANTOM = 'fantom',
  SOLANA = 'solana',
  HYPERLEDGER_FABRIC = 'hyperledger_fabric',
  HYPERLEDGER_BESU = 'hyperledger_besu',
  QUORUM = 'quorum',
  CORDa = 'corda',
  CUSTOM = 'custom',
}

export enum TraceabilityType {
  PRODUCT = 'product',
  BATCH = 'batch',
  SHIPMENT = 'shipment',
  DOCUMENT = 'document',
  CERTIFICATE = 'certificate',
  COMPLIANCE = 'compliance',
  CARBON_CREDIT = 'carbon_credit',
  ORIGIN = 'origin',
  CUSTODY = 'custody',
  CUSTOM = 'custom',
}

export enum TraceabilityStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ON_CHAIN = 'on_chain',
  VERIFIED = 'verified',
  DISPUTED = 'disputed',
  REVOKED = 'revoked',
  ARCHIVED = 'archived',
}

@Entity('blockchain_traceability')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
export class BlockchainTraceability {
  @PrimaryGeneratedColumn('uuid')
  id: string;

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

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: TraceabilityType,
    default: TraceabilityType.PRODUCT,
  })
  type: TraceabilityType;

  @Column({
    type: 'simple-enum',
    enum: TraceabilityStatus,
    default: TraceabilityStatus.DRAFT,
  })
  status: TraceabilityStatus;

  @Column({
    type: 'simple-enum',
    enum: BlockchainNetwork,
    default: BlockchainNetwork.POLYGON,
  })
  network: BlockchainNetwork;

  @Column({ type: 'simple-json', default: '{}' })
  contract: {
    address: string | null;
    abi: Record<string, unknown> | null;
    bytecode: string | null;
    deployedAt: string | null;
    deployedBy: string | null;
    verified: boolean;
    verificationUrl: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  token: {
    standard: 'ERC20' | 'ERC721' | 'ERC1155' | 'ERC3643' | 'custom';
    tokenId: string | null;
    uri: string | null;
    metadata: Record<string, unknown>;
    supply: string | null;
    minted: boolean;
    mintedAt: string | null;
    mintTxHash: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  asset: {
    externalId: string | null;
    name: string;
    category: string;
    attributes: Record<string, unknown>;
    images: string[];
    documents: Array<{ name: string; url: string; hash: string; type: string }>;
    certifications: Array<{ name: string; issuer: string; issuedAt: string; expiresAt: string | null; url: string }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  provenance: {
    origin: {
      location: string;
      coordinates: { lat: number; lng: number } | null;
      facility: string | null;
      timestamp: string;
      actor: string | null;
    };
    chain: Array<{
      step: number;
      event: string;
      actor: string;
      location: string;
      coordinates: { lat: number; lng: number } | null;
      timestamp: string;
      data: Record<string, unknown>;
      txHash: string | null;
      blockNumber: number | null;
      verified: boolean;
    }>;
    currentCustodian: string | null;
    custodyHistory: Array<{
      from: string;
      to: string;
      timestamp: string;
      txHash: string | null;
      reason: string;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  compliance: {
    standards: string[];
    certifications: Array<{ standard: string; status: string; verifiedAt: string | null; expiresAt: string | null }>;
    audits: Array<{ auditor: string; date: string; result: string; reportUrl: string | null }>;
    regulations: Array<{ regulation: string; jurisdiction: string; compliant: boolean }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  privacy: {
    level: 'public' | 'private' | 'permissioned' | 'zero_knowledge';
    encryption: boolean;
    zkProofs: boolean;
    accessControl: Array<{ role: string; permissions: string[] }>;
    dataClassification: 'public' | 'internal' | 'confidential' | 'restricted';
  };

  @Column({ type: 'simple-json', default: '{}' })
  interoperability: {
    crossChain: boolean;
    bridges: Array<{ network: string; bridge: string; status: string }>;
    standards: string[];
    apis: Array<{ endpoint: string; auth: string; spec: string }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  analytics: {
    totalTransfers: number;
    uniqueHolders: number;
    totalVolume: string;
    averageHoldTime: number;
    lastTransferAt: string | null;
    priceHistory: Array<{ timestamp: string; price: string; currency: string }>;
  };

  @OneToMany(() => BlockchainTransaction, (tx) => tx.traceability)
  transactions: BlockchainTransaction[];

  @OneToMany(() => SmartContract, (sc) => sc.traceability)
  smartContracts: SmartContract[];

  @OneToMany(() => Token, (t) => t.traceability)
  tokens: Token[];

  @OneToMany(() => Wallet, (w) => w.traceability)
  wallets: Wallet[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}