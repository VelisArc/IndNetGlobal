import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export enum NetworkNodeType {
  BUYER = 'buyer',
  SUPPLIER = 'supplier',
  PLATFORM = 'platform',
  MANUFACTURER = 'manufacturer',
  DISTRIBUTOR = 'distributor',
  LOGISTICS = 'logistics',
  SERVICE_PROVIDER = 'service_provider',
}

export enum NetworkNodeStatus {
  PENDING_VERIFICATION = 'pending_verification',
  VERIFIED = 'verified',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  INACTIVE = 'inactive',
  REJECTED = 'rejected',
}

export enum ConnectionType {
  SUPPLIER = 'supplier',
  BUYER = 'buyer',
  PARTNER = 'partner',
  LOGISTICS = 'logistics',
  DISTRIBUTOR = 'distributor',
}

export enum ConnectionStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  TERMINATED = 'terminated',
  EXPIRED = 'expired',
}

export enum GroupBuyingStatus {
  FORMING = 'forming',
  OPEN = 'open',
  COMMITTED = 'committed',
  NEGOTIATING = 'negotiating',
  AWARDED = 'awarded',
  CANCELLED = 'cancelled',
  COMPLETED = 'completed',
}

export enum GroupBuyingRole {
  ORGANIZER = 'organizer',
  PARTICIPANT = 'participant',
}

export enum InvitationStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  DECLINED = 'declined',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
}

export enum DiscoveryIntent {
  SOURCING = 'sourcing',
  SELLING = 'selling',
  PARTNERSHIP = 'partnership',
  INVESTMENT = 'investment',
}

export enum TransactionType {
  PURCHASE = 'purchase',
  SALE = 'sale',
  GROUP_BUY = 'group_buy',
  CONSORTIUM = 'consortium',
  SERVICE = 'service',
}

// ---------------------------------------------------------------------------
// Entities
// ---------------------------------------------------------------------------

@Entity('bn_network_nodes')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'nodeType'])
@Index(['industry', 'region'])
export class BNNetworkNodeEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @Column({ length: 40 })
  nodeType: NetworkNodeType;

  @Column({ length: 200 })
  displayName: string;

  @Column({ length: 200, nullable: true })
  legalName: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ length: 300, nullable: true })
  website: string | null;

  @Column({ length: 500, nullable: true })
  logoUrl: string | null;

  @Column({ length: 120, nullable: true })
  industry: string | null;

  @Column({ length: 120, nullable: true })
  subIndustry: string | null;

  @Column({ length: 120, nullable: true })
  region: string | null;

  @Column({ length: 120, nullable: true })
  country: string | null;

  @Column({ length: 120, nullable: true })
  city: string | null;

  @Column({ type: 'simple-json', nullable: true })
  address: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  coordinates: { lat: number; lng: number } | null;

  @Column({ type: 'int', nullable: true })
  employeeCount: number | null;

  @Column('decimal', { precision: 18, scale: 2, nullable: true })
  annualRevenueUsd: number | null;

  @Column({ type: 'simple-json', nullable: true })
  certifications: string[] | null;

  @Column({ type: 'simple-json', nullable: true })
  capabilities: string[] | null;

  @Column({ type: 'simple-json', nullable: true })
  productsServices: Record<string, any> | null;

  @Column({ length: 120, nullable: true })
  preferredPaymentTerms: string | null;

  @Column({ type: 'simple-json', nullable: true })
  preferredCurrencies: string[] | null;

  @Column({ type: 'simple-json', nullable: true })
  shippingRegions: string[] | null;

  @Column('decimal', { precision: 14, scale: 2, nullable: true })
  minimumOrderValue: number | null;

  @Column('decimal', { precision: 14, scale: 2, nullable: true })
  maximumOrderValue: number | null;

  @Column({ type: 'int', nullable: true })
  leadTimeDays: number | null;

  @Column({ type: 'simple-json', nullable: true })
  qualityStandards: string[] | null;

  @Column({ type: 'simple-json', nullable: true })
  networkPreferences: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any> | null;

  @Column({ length: 40, default: 'pending_verification' })
  status: NetworkNodeStatus;

  @Column({ default: true })
  isPublic: boolean;

  @Column({ default: true })
  acceptsInvitations: boolean;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  reputationScore: number;

  @Column({ length: 40, default: 'unverified' })
  verificationLevel: string;

  @Column({ type: Date, nullable: true })
  verifiedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  verifiedBy: string | null;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('bn_connections')
@Index(['sourceNodeId', 'targetNodeId'], { unique: true })
@Index(['organizationId', 'status'])
export class BNConnectionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @Column({ type: 'uuid' })
  sourceNodeId: string;

  @ManyToOne(() => BNNetworkNodeEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sourceNodeId' })
  sourceNode: BNNetworkNodeEntity;

  @Column({ type: 'uuid' })
  targetNodeId: string;

  @ManyToOne(() => BNNetworkNodeEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'targetNodeId' })
  targetNode: BNNetworkNodeEntity;

  @Column({ length: 40 })
  connectionType: ConnectionType;

  @Column({ length: 40, default: 'pending' })
  status: ConnectionStatus;

  @Column({ type: Date, nullable: true })
  expiresAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string | null;

  @Column({ type: 'uuid', nullable: true })
  initiatedBy: string | null;

  @Column({ type: 'simple-json', nullable: true })
  terms: Record<string, any> | null;

  @Column({ type: Date, nullable: true })
  startedAt: Date | null;

  @Column({ type: Date, nullable: true })
  terminatedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  terminationReason: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('bn_group_buying')
@Index(['organizationId', 'status'])
@Index(['category', 'status'])
export class BNGroupBuyingEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @Column({ type: 'uuid' })
  organizerNodeId: string;

  @ManyToOne(() => BNNetworkNodeEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizerNodeId' })
  organizerNode: BNNetworkNodeEntity;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ length: 120, nullable: true })
  category: string | null;

  @Column({ length: 120, nullable: true })
  subCategory: string | null;

  @Column({ type: 'simple-json', nullable: true })
  productSpecification: Record<string, any> | null;

  @Column('decimal', { precision: 16, scale: 3 })
  targetQuantity: number;

  @Column({ length: 40 })
  quantityUnit: string;

  @Column('decimal', { precision: 14, scale: 2, nullable: true })
  estimatedUnitPrice: number | null;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'simple-json', nullable: true })
  deliveryLocation: Record<string, any> | null;

  @Column({ type: Date, nullable: true })
  deliveryDate: Date | null;

  @Column({ length: 120, nullable: true })
  paymentTerms: string | null;

  @Column({ type: 'int', default: 1 })
  minimumParticipants: number;

  @Column({ type: 'int', nullable: true })
  maximumParticipants: number | null;

  @Column({ type: Date, nullable: true })
  deadline: Date | null;

  @Column({ length: 40, default: 'forming' })
  status: GroupBuyingStatus;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any> | null;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string | null;

  @OneToMany(() => BNGroupBuyingParticipantEntity, (p) => p.groupBuying)
  participants: BNGroupBuyingParticipantEntity[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('bn_group_buying_participants')
@Index(['groupBuyingId', 'nodeId'], { unique: true })
export class BNGroupBuyingParticipantEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  groupBuyingId: string;

  @ManyToOne(() => BNGroupBuyingEntity, (g) => g.participants, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'groupBuyingId' })
  groupBuying: BNGroupBuyingEntity;

  @Column({ type: 'uuid' })
  nodeId: string;

  @ManyToOne(() => BNNetworkNodeEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'nodeId' })
  node: BNNetworkNodeEntity;

  @Column({ length: 40, default: 'participant' })
  role: GroupBuyingRole;

  @Column('decimal', { precision: 16, scale: 3, default: 0 })
  committedQuantity: number;

  @Column('decimal', { precision: 14, scale: 2, nullable: true })
  maxPricePerUnit: number | null;

  @Column({ type: 'simple-json', nullable: true })
  deliveryLocation: Record<string, any> | null;

  @Column({ type: 'text', nullable: true })
  specialRequirements: string | null;

  @Column({ length: 40, default: 'committed' })
  status: string;

  @Column('decimal', { precision: 5, scale: 2, nullable: true })
  evaluationScore: number | null;

  @Column({ type: 'text', nullable: true })
  evaluationNotes: string | null;

  @Column({ type: Date, nullable: true })
  evaluatedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  evaluatedBy: string | null;

  @Column({ type: Date, nullable: true })
  joinedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('bn_group_buying_bids')
@Index(['groupBuyingId', 'supplierNodeId'])
export class BNGroupBuyingBidEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  groupBuyingId: string;

  @ManyToOne(() => BNGroupBuyingEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'groupBuyingId' })
  groupBuying: BNGroupBuyingEntity;

  @Column({ type: 'uuid' })
  supplierNodeId: string;

  @ManyToOne(() => BNNetworkNodeEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'supplierNodeId' })
  supplierNode: BNNetworkNodeEntity;

  @Column('decimal', { precision: 14, scale: 2 })
  unitPrice: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column('decimal', { precision: 16, scale: 3 })
  availableQuantity: number;

  @Column({ type: 'int', nullable: true })
  deliveryLeadTimeDays: number | null;

  @Column({ length: 120, nullable: true })
  paymentTerms: string | null;

  @Column({ type: 'text', nullable: true })
  warrantyTerms: string | null;

  @Column({ type: 'simple-json', nullable: true })
  certificationsProvided: string[] | null;

  @Column({ type: 'simple-json', nullable: true })
  technicalCompliance: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  esgCommitments: Record<string, any> | null;

  @Column({ length: 40, default: 'submitted' })
  status: string;

  @Column('decimal', { precision: 14, scale: 2, nullable: true })
  finalUnitPrice: number | null;

  @Column({ type: Date, nullable: true })
  awardedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('bn_invitations')
@Index(['toNodeId', 'status'])
@Index(['fromNodeId', 'status'])
export class BNInvitationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @Column({ type: 'uuid' })
  fromNodeId: string;

  @ManyToOne(() => BNNetworkNodeEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'fromNodeId' })
  fromNode: BNNetworkNodeEntity;

  @Column({ type: 'uuid' })
  toNodeId: string;

  @ManyToOne(() => BNNetworkNodeEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'toNodeId' })
  toNode: BNNetworkNodeEntity;

  @Column({ length: 60 })
  invitationType: string;

  @Column({ length: 200 })
  subject: string;

  @Column({ type: 'text', nullable: true })
  message: string | null;

  @Column({ length: 60, nullable: true })
  connectionType: string | null;

  @Column({ type: 'simple-json', nullable: true })
  proposedTerms: Record<string, any> | null;

  @Column({ length: 40, default: 'pending' })
  status: InvitationStatus;

  @Column({ type: Date, nullable: true })
  respondedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  responseMessage: string | null;

  @Column({ type: Date, nullable: true })
  expiresAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('bn_discovery_requests')
@Index(['organizationId', 'status'])
@Index(['category', 'intent'])
export class BNDiscoveryRequestEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @Column({ type: 'uuid' })
  requesterNodeId: string;

  @ManyToOne(() => BNNetworkNodeEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'requesterNodeId' })
  requesterNode: BNNetworkNodeEntity;

  @Column({ length: 40 })
  intent: DiscoveryIntent;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ length: 120, nullable: true })
  category: string | null;

  @Column({ length: 120, nullable: true })
  subCategory: string | null;

  @Column({ type: 'simple-json', nullable: true })
  specifications: Record<string, any> | null;

  @Column('decimal', { precision: 16, scale: 3, nullable: true })
  quantity: number | null;

  @Column({ length: 40, nullable: true })
  quantityUnit: string | null;

  @Column('decimal', { precision: 14, scale: 2, nullable: true })
  budgetMin: number | null;

  @Column('decimal', { precision: 14, scale: 2, nullable: true })
  budgetMax: number | null;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ length: 120, nullable: true })
  preferredRegion: string | null;

  @Column({ type: 'simple-json', nullable: true })
  preferredCountries: string[] | null;

  @Column({ type: 'simple-json', nullable: true })
  requiredCertifications: string[] | null;

  @Column({ length: 120, nullable: true })
  timeline: string | null;

  @Column({ default: false })
  isAnonymous: boolean;

  @Column({ type: 'simple-json', nullable: true })
  matchCriteria: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any> | null;

  @Column({ length: 40, default: 'open' })
  status: string;

  @Column({ type: 'int', default: 0 })
  matchesCount: number;

  @Column({ type: 'int', default: 0 })
  responsesCount: number;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string | null;

  @OneToMany(() => BNDiscoveryResponseEntity, (r) => r.discoveryRequest)
  responses: BNDiscoveryResponseEntity[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('bn_discovery_responses')
@Index(['discoveryRequestId', 'responderNodeId'])
export class BNDiscoveryResponseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  discoveryRequestId: string;

  @ManyToOne(() => BNDiscoveryRequestEntity, (r) => r.responses, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'discoveryRequestId' })
  discoveryRequest: BNDiscoveryRequestEntity;

  @Column({ type: 'uuid' })
  responderNodeId: string;

  @ManyToOne(() => BNNetworkNodeEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'responderNodeId' })
  responderNode: BNNetworkNodeEntity;

  @Column({ length: 60 })
  responseType: string;

  @Column({ type: 'text', nullable: true })
  message: string | null;

  @Column({ type: 'simple-json', nullable: true })
  proposedTerms: Record<string, any> | null;

  @Column({ length: 40, default: 'submitted' })
  status: string;

  @Column({ type: Date, nullable: true })
  respondedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  responseMessage: string | null;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('bn_transactions')
@Index(['organizationId', 'status'])
export class BNTransactionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @Column({ type: 'uuid' })
  sourceNodeId: string;

  @ManyToOne(() => BNNetworkNodeEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sourceNodeId' })
  sourceNode: BNNetworkNodeEntity;

  @Column({ type: 'uuid' })
  targetNodeId: string;

  @ManyToOne(() => BNNetworkNodeEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'targetNodeId' })
  targetNode: BNNetworkNodeEntity;

  @Column({ type: 'uuid', nullable: true })
  connectionId: string | null;

  @Column({ length: 60 })
  transactionType: TransactionType;

  @Column({ type: 'uuid', nullable: true })
  groupBuyingId: string | null;

  @Column({ type: 'uuid', nullable: true })
  discoveryRequestId: string | null;

  @Column({ length: 200, nullable: true })
  title: string | null;

  @Column('decimal', { precision: 16, scale: 2, default: 0 })
  amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any> | null;

  @Column({ length: 40, default: 'pending' })
  status: string;

  @Column({ type: Date, nullable: true })
  date: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('bn_reviews')
@Index(['revieweeNodeId', 'status'])
export class BNReviewEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @Column({ type: 'uuid' })
  reviewerNodeId: string;

  @ManyToOne(() => BNNetworkNodeEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'reviewerNodeId' })
  reviewerNode: BNNetworkNodeEntity;

  @Column({ type: 'uuid' })
  revieweeNodeId: string;

  @ManyToOne(() => BNNetworkNodeEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'revieweeNodeId' })
  revieweeNode: BNNetworkNodeEntity;

  @Column({ type: 'uuid', nullable: true })
  connectionId: string | null;

  @Column({ type: 'uuid', nullable: true })
  transactionId: string | null;

  @Column({ type: 'int' })
  rating: number;

  @Column({ length: 200, nullable: true })
  title: string | null;

  @Column({ type: 'text', nullable: true })
  comment: string | null;

  @Column({ type: 'simple-json', nullable: true })
  categories: Record<string, number> | null;

  @Column({ default: true })
  isPublic: boolean;

  @Column({ default: false })
  isVerified: boolean;

  @Column({ length: 40, default: 'published' })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('bn_consortia')
@Index(['organizationId', 'status'])
export class BNConsortiumEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @Column({ type: 'uuid' })
  organizerNodeId: string;

  @ManyToOne(() => BNNetworkNodeEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizerNodeId' })
  organizerNode: BNNetworkNodeEntity;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'text', nullable: true })
  purpose: string | null;

  @Column({ length: 120, nullable: true })
  industry: string | null;

  @Column({ length: 60, nullable: true })
  governanceModel: string | null;

  @Column({ type: 'simple-json', nullable: true })
  membershipRules: Record<string, any> | null;

  @Column({ length: 40, default: 'forming' })
  status: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any> | null;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string | null;

  @OneToMany(() => BNConsortiumMemberEntity, (m) => m.consortium)
  members: BNConsortiumMemberEntity[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('bn_consortium_members')
@Index(['consortiumId', 'nodeId'], { unique: true })
export class BNConsortiumMemberEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  consortiumId: string;

  @ManyToOne(() => BNConsortiumEntity, (c) => c.members, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'consortiumId' })
  consortium: BNConsortiumEntity;

  @Column({ type: 'uuid' })
  nodeId: string;

  @ManyToOne(() => BNNetworkNodeEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'nodeId' })
  node: BNNetworkNodeEntity;

  @Column({ length: 60, default: 'member' })
  role: string;

  @Column('decimal', { precision: 8, scale: 2, default: 1 })
  votingWeight: number;

  @Column({ length: 40, default: 'active' })
  status: string;

  @Column({ type: Date, nullable: true })
  joinedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('bn_network_analytics')
@Index(['organizationId', 'date'])
export class BNNetworkAnalyticsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @Column({ type: Date })
  date: string;

  @Column({ type: 'int', default: 0 })
  connectionsCount: number;

  @Column({ type: 'int', default: 0 })
  activeConnections: number;

  @Column({ type: 'int', default: 0 })
  invitationsSent: number;

  @Column({ type: 'int', default: 0 })
  invitationsAccepted: number;

  @Column({ type: 'int', default: 0 })
  groupBuysJoined: number;

  @Column({ type: 'int', default: 0 })
  discoveryRequests: number;

  @Column({ type: 'int', default: 0 })
  discoveryResponses: number;

  @Column({ type: 'int', default: 0 })
  transactionsCount: number;

  @Column('decimal', { precision: 16, scale: 2, default: 0 })
  transactionValue: number;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  averageRating: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any> | null;

  @CreateDateColumn()
  createdAt: Date;
}

/** Every Business Network entity, for `TypeOrmModule.forFeature([...])`. */
export const BNEntities = [
  BNNetworkNodeEntity,
  BNConnectionEntity,
  BNGroupBuyingEntity,
  BNGroupBuyingParticipantEntity,
  BNGroupBuyingBidEntity,
  BNInvitationEntity,
  BNDiscoveryRequestEntity,
  BNDiscoveryResponseEntity,
  BNTransactionEntity,
  BNReviewEntity,
  BNConsortiumEntity,
  BNConsortiumMemberEntity,
  BNNetworkAnalyticsEntity,
];
