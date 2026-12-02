import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ListType {
  DENIED_PARTY = 'denied_party',
  RESTRICTED_PARTY = 'restricted_party',
  WATCH_LIST = 'watch_list',
  SANCTIONS_LIST = 'sanctions_list',
  PEP_LIST = 'pep_list',
  ADVERSE_MEDIA = 'adverse_media',
}

export enum ListSource {
  OFAC = 'ofac',
  UN = 'un',
  EU = 'eu',
  UK = 'uk',
  INDIA = 'india',
  INTERPOL = 'interpol',
  CUSTOM = 'custom',
}

export enum ListStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
}

export enum PartyType {
  INDIVIDUAL = 'individual',
  ORGANIZATION = 'organization',
  VESSEL = 'vessel',
  AIRCRAFT = 'aircraft',
}

export enum ScreeningType {
  CUSTOMER = 'customer',
  SUPPLIER = 'supplier',
  PARTNER = 'partner',
  EMPLOYEE = 'employee',
  TRANSACTION = 'transaction',
}

export enum ScreeningStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
  MATCH_FOUND = 'match_found',
  NO_MATCH = 'no_match',
  ERROR = 'error',
  REVIEW_REQUIRED = 'review_required',
}

export enum MatchStatus {
  PENDING_REVIEW = 'pending_review',
  TRUE_POSITIVE = 'true_positive',
  FALSE_POSITIVE = 'false_positive',
  ESCALATED = 'escalated',
  RESOLVED = 'resolved',
}

export enum MatchConfidence {
  EXACT = 'exact',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

@Entity('denied_party_lists')
@Index(['organizationId', 'listType'])
@Index(['organizationId', 'status'])
@Index(['listId'])
@Index(['name'])
export class DeniedPartyList {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  createdById: string;

  @Column()
  @Index()
  listId: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: ListType })
  @Index()
  listType: ListType;

  @Column({ type: 'enum', enum: ListSource })
  @Index()
  source: ListSource;

  @Column({ type: 'enum', enum: ListStatus, default: ListStatus.ACTIVE })
  @Index()
  status: ListStatus;

  @Column({ type: 'text', nullable: true })
  sourceUrl: string;

  @Column({ type: 'text', nullable: true })
  referenceNumber: string;

  @Column({ type: 'int', default: 0 })
  entryCount: number;

  @Column({ nullable: true })
  lastUpdatedAt: Date;

  @Column({ nullable: true })
  lastSyncAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  updatedById: string;

  @OneToMany(() => DeniedPartyEntry, (e) => e.list)
  entries: DeniedPartyEntry[];
}

@Entity('denied_party_entries')
@Index(['organizationId', 'partyType'])
@Index(['organizationId', 'listId'])
@Index(['entryId'])
@Index(['name'])
@Index(['country'])
export class DeniedPartyEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  listId: string;

  @ManyToOne(() => DeniedPartyList)
  @JoinColumn({ name: 'listId' })
  list: DeniedPartyList;

  @Column()
  @Index()
  entryId: string;

  @Column()
  name: string;

  @Column({ type: 'enum', enum: PartyType })
  @Index()
  partyType: PartyType;

  @Column({ type: 'text', nullable: true })
  aliases: string;

  @Column({ type: 'text', nullable: true })
  address: string;

  @Column({ type: 'text', nullable: true })
  country: string;

  @Column({ type: 'text', nullable: true })
  countryCode: string;

  @Column({ type: 'text', nullable: true })
  nationality: string;

  @Column({ type: 'text', nullable: true })
  idNumber: string;

  @Column({ type: 'text', nullable: true })
  idType: string;

  @Column({ type: 'text', nullable: true })
  passportNumber: string;

  @Column({ type: 'text', nullable: true })
  vesselName: string;

  @Column({ type: 'text', nullable: true })
  imoNumber: string;

  @Column({ type: 'text', nullable: true })
  callsign: string;

  @Column({ type: 'text', nullable: true })
  aircraftTailNumber: string;

  @Column({ type: 'text', nullable: true })
  designation: string;

  @Column({ type: 'text', nullable: true })
  program: string;

  @Column({ type: 'text', nullable: true })
  action: string;

  @Column({ type: 'text', nullable: true })
  reason: string;

  @Column({ type: 'jsonb', nullable: true })
  additionalData: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  sourceUrl: string;

  @Column({ nullable: true })
  effectiveDate: Date;

  @Column({ nullable: true })
  expirationDate: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('screening_records')
@Index(['organizationId', 'screeningType'])
@Index(['organizationId', 'status'])
@Index(['screeningId'])
@Index(['entityName'])
@Index(['createdAt'])
export class ScreeningRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column()
  @Index()
  screeningId: string;

  @Column({ type: 'enum', enum: ScreeningType })
  @Index()
  screeningType: ScreeningType;

  @Column({ type: 'enum', enum: ScreeningStatus, default: ScreeningStatus.PENDING })
  @Index()
  status: ScreeningStatus;

  @Column()
  entityName: string;

  @Column({ type: 'text', nullable: true })
  entityType: string;

  @Column({ type: 'text', nullable: true })
  entityId: string;

  @Column({ type: 'jsonb', nullable: true })
  entityAttributes: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  listsScreened: string[];

  @Column({ type: 'int', default: 0 })
  totalMatches: number;

  @Column({ type: 'int', default: 0 })
  truePositives: number;

  @Column({ type: 'int', default: 0 })
  falsePositives: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  matchScore: number;

  @Column({ type: 'text', nullable: true })
  screeningNotes: string;

  @Column({ type: 'uuid', nullable: true })
  reviewedById: string;

  @Column({ nullable: true })
  reviewedAt: Date;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  updatedById: string;

  @OneToMany(() => ScreeningMatch, (m) => m.screeningRecord)
  matches: ScreeningMatch[];
}

@Entity('screening_matches')
@Index(['organizationId', 'matchStatus'])
@Index(['organizationId', 'confidence'])
@Index(['screeningRecordId'])
@Index(['matchId'])
@Index(['createdAt'])
export class ScreeningMatch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  screeningRecordId: string;

  @ManyToOne(() => ScreeningRecord)
  @JoinColumn({ name: 'screeningRecordId' })
  screeningRecord: ScreeningRecord;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  listId: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  entryId: string;

  @Column()
  @Index()
  matchId: string;

  @Column()
  matchedName: string;

  @Column({ type: 'text', nullable: true })
  listName: string;

  @Column({ type: 'text', nullable: true })
  listType: string;

  @Column({ type: 'enum', enum: MatchConfidence })
  @Index()
  confidence: MatchConfidence;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  similarityScore: number;

  @Column({ type: 'enum', enum: MatchStatus, default: MatchStatus.PENDING_REVIEW })
  @Index()
  matchStatus: MatchStatus;

  @Column({ type: 'jsonb', nullable: true })
  matchedAttributes: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  matchReason: string;

  @Column({ type: 'text', nullable: true })
  analystDecision: string;

  @Column({ type: 'text', nullable: true })
  analystNotes: string;

  @Column({ nullable: true })
  decidedAt: Date;

  @Column({ nullable: true })
  decidedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
