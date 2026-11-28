import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum HSCodeVersion {
  HS2017 = 'hs2017',
  HS2022 = 'hs2022',
  HS2027 = 'hs2027',
}

export enum RegulationType {
  IMPORT = 'import',
  EXPORT = 'export',
  SANCTIONS = 'sanctions',
  EMBARGO = 'embargo',
  LICENSE = 'license',
  QUOTA = 'quota',
  TARIFF = 'tariff',
  PREFERENTIAL = 'preferential',
  CERTIFICATION = 'certification',
  LABELING = 'labeling',
  PACKAGING = 'packaging',
  DOCUMENTATION = 'documentation',
}

export enum RegulationStatus {
  ACTIVE = 'active',
  PENDING = 'pending',
  EXPIRED = 'expired',
  SUPERSEDED = 'superseded',
  DRAFT = 'draft',
}

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum ScreeningResult {
  CLEAR = 'clear',
  POTENTIAL_MATCH = 'potential_match',
  CONFIRMED_MATCH = 'confirmed_match',
  ERROR = 'error',
}

export enum LicenseStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
}

export enum DeclarationStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  AMENDED = 'amended',
  CANCELLED = 'cancelled',
}

// Shared by the legacy DTO surface and newer trade-compliance workflows.
export enum ComplianceRegulation {
  IMPORT = 'import',
  EXPORT = 'export',
  SANCTIONS = 'sanctions',
  EMBARGO = 'embargo',
  LICENSE = 'license',
  TARIFF = 'tariff',
  QUOTA = 'quota',
  PREFERENTIAL = 'preferential',
}

export enum ScreeningType {
  PARTY = 'party',
  END_USER = 'end_user',
  END_USE = 'end_use',
  SHIPMENT = 'shipment',
}

export enum LicenseType {
  EXPORT = 'export',
  IMPORT = 'import',
  GENERAL = 'general',
  INDIVIDUAL = 'individual',
  GLOBAL = 'global',
  REEXPORT = 'reexport',
  BROKER = 'broker',
  TECHNICAL_ASSISTANCE = 'technical_assistance',
}

export enum CustomsEntryType {
  IMPORT = 'import',
  EXPORT = 'export',
  TRANSIT = 'transit',
  WAREHOUSE = 'warehouse',
  TEMPORARY = 'temporary',
  RE_EXPORT = 're_export',
}

export enum CustomsEntryStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  CLEARED = 'cleared',
  HELD = 'held',
  CANCELLED = 'cancelled',
}

export enum OriginRuleType {
  WHOLLY_OBTAINED = 'wholly_obtained',
  TARIFF_SHIFT = 'tariff_shift',
  REGIONAL_VALUE_CONTENT = 'regional_value_content',
  SPECIFIC_PROCESSING = 'specific_processing',
  CUMULATIVE = 'cumulative',
  DE_MINIMIS = 'de_minimis',
}

export enum TradeAgreementType {
  FREE_TRADE = 'free_trade',
  CUSTOMS_UNION = 'customs_union',
  PREFERENTIAL = 'preferential',
  ECONOMIC_PARTNERSHIP = 'economic_partnership',
  BILATERAL = 'bilateral',
  MULTILATERAL = 'multilateral',
}

export enum AuditType {
  INTERNAL = 'internal',
  EXTERNAL = 'external',
  REGULATORY = 'regulatory',
  COMPLIANCE = 'compliance',
  SUPPLIER = 'supplier',
}

export enum AuditStatus {
  PLANNED = 'planned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum FindingSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum PreferenceClaimStatus {
  PENDING = 'pending',
  VERIFIED = 'verified',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
}

@Entity('hs_codes')
@Index(['organizationId', 'code', 'version'], { unique: true })
@Index(['code', 'version'])
@Index(['organizationId', 'parentCode', 'version'])
export class HSCodeEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 20 })
  code: string;

  @Column({ length: 255 })
  description: string;

  @Column({ type: 'enum', enum: HSCodeVersion })
  version: HSCodeVersion;

  @Column({ length: 20, nullable: true })
  parentCode: string;

  @Column({ type: 'int', default: 1 })
  level: number;

  @Column({ type: 'jsonb', nullable: true })
  attributes: {
    unitOfMeasure?: string;
    isDutyFree?: boolean;
    isRestricted?: boolean;
    requiresLicense?: boolean;
    quotaApplicable?: boolean;
    preferentialOrigin?: boolean;
    supplementaryUnits?: string[];
    notes?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  dutyRates: Array<{
    country: string;
    rateType: 'ad_valorem' | 'specific' | 'compound' | 'mixed';
    rateValue: number;
    rateUnit?: string;
    preferentialRate?: number;
    agreement?: string;
    effectiveDate: string;
    expiryDate?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  regulations: Array<{
    regulationId: string;
    regulationType: RegulationType;
    description: string;
    effectiveDate: string;
    expiryDate?: string;
  }>;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @ManyToOne(() => HSCodeEntity)
  @JoinColumn([
    { name: 'organization_id', referencedColumnName: 'organizationId' },
    { name: 'parent_code', referencedColumnName: 'code' },
    { name: 'version', referencedColumnName: 'version' },
  ])
  parent: HSCodeEntity;

  @OneToMany(() => HSCodeEntity, c => c.parent)
  children: HSCodeEntity[];
}

@Entity('trade_regulations')
@Index(['organizationId', 'regulationType', 'status'])
@Index(['country', 'regulationType', 'status'])
@Index(['hsCode', 'country'])
export class TradeRegulationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  referenceNumber: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: RegulationType })
  regulationType: RegulationType;

  @Column({ type: 'enum', enum: RegulationStatus, default: RegulationStatus.DRAFT })
  status: RegulationStatus;

  @Column({ length: 100, nullable: true })
  country: string;

  @Column({ length: 20, nullable: true })
  hsCode: string;

  @Column({ type: 'jsonb', nullable: true })
  applicableHsCodes: string[];

  @Column({ type: 'jsonb', nullable: true })
  requirements: Array<{
    requirementType: 'license' | 'certificate' | 'permit' | 'declaration' | 'inspection' | 'labeling' | 'packaging' | 'documentation';
    description: string;
    authority: string;
    validForDays?: number;
    fees?: { amount: number; currency: string };
    processingTimeDays?: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  restrictions: Array<{
    restrictionType: 'prohibited' | 'restricted' | 'quota' | 'embargo' | 'sanction';
    description: string;
    applicableParties?: string[];
    exceptions?: string[];
  }>;

  @Column({ type: 'jsonb', nullable: true })
  preferentialTreatment: {
    agreement: string;
    partnerCountries: string[];
    rulesOfOrigin: string;
    certificateRequired: boolean;
    reducedDutyRate?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  sanctions: {
    list: 'OFAC' | 'EU' | 'UN' | 'UK' | 'CANADA' | 'AUSTRALIA' | 'JAPAN' | 'CUSTOM';
    listVersion: string;
    entityTypes: string[];
    screeningFields: string[];
  };

  @Column({ type: 'date', nullable: true })
  effectiveDate: Date;

  @Column({ type: 'date', nullable: true })
  expiryDate: Date;

  @Column({ type: 'date', nullable: true })
  publishedDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @OneToMany(() => ComplianceCheckEntity, c => c.regulation)
  complianceChecks: ComplianceCheckEntity[];
}

@Entity('trade_parties')
@Index(['organizationId', 'partyType'])
@Index(['riskLevel', 'lastScreenedAt'])
@Index(['organizationId', 'name'])
export class TradePartyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 50 })
  partyType: string;

  @Column({ length: 255 })
  name: string;

  @Column({ length: 255, nullable: true })
  alternativeNames: string;

  @Column({ length: 100, nullable: true })
  taxId: string;

  @Column({ length: 100, nullable: true })
  vatNumber: string;

  @Column({ length: 100, nullable: true })
  eoriNumber: string;

  @Column({ length: 100, nullable: true })
  dunsNumber: string;

  @Column({ length: 100, nullable: true })
  lei: string;

  @Column({ type: 'jsonb', nullable: true })
  address: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  sanctionsScreening: {
    status: ScreeningResult;
    lastScreenedAt: string;
    listsScreened: string[];
    matches: Array<{
      list: string;
      listVersion: string;
      matchScore: number;
      matchedFields: string[];
      matchedEntity: string;
      matchType: 'exact' | 'fuzzy' | 'alias' | 'address';
      reviewStatus: 'pending' | 'cleared' | 'confirmed' | 'false_positive';
      reviewedBy?: string;
      reviewedAt?: string;
      notes?: string;
    }>;
  };

  @Column({ type: 'enum', enum: RiskLevel, default: RiskLevel.LOW })
  riskLevel: RiskLevel;

  @Column({ type: 'jsonb', nullable: true })
  riskFactors: string[];

  @Column({ type: 'jsonb', nullable: true })
  complianceFlags: Array<{
    flag: string;
    description: string;
    severity: RiskLevel;
    detectedAt: string;
    resolved: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  lastScreenedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @OneToMany(() => ComplianceCheckEntity, c => c.party)
  complianceChecks: ComplianceCheckEntity[];
}

@Entity('compliance_checks')
@Index(['organizationId', 'result'])
@Index(['organizationId', 'transactionId'])
@Index(['partyId', 'createdAt'])
export class ComplianceCheckEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  transactionId: string;

  @Column({ type: 'uuid', nullable: true })
  partyId: string;

  @Column({ type: 'uuid', nullable: true })
  regulationId: string;

  @Column({ length: 50 })
  checkType: string;

  @Column({ type: 'enum', enum: ScreeningResult })
  result: ScreeningResult;

  @Column({ type: 'jsonb', nullable: true })
  details: {
    checksPerformed: Array<{
      check: string;
      passed: boolean;
      details: string;
      severity: RiskLevel;
    }>;
    matches: Array<{
      rule: string;
      matchedValue: string;
      expectedValue: string;
      severity: RiskLevel;
    }>;
    requiredActions: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  screenedData: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  screenedById: string;

  @Column({ type: 'uuid', nullable: true })
  reviewedById: string;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string;

  @CreateDateColumn()
  createdAt: Date;

  @Column({ nullable: true })
  reviewedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => TradeRegulationEntity, r => r.complianceChecks)
  @JoinColumn({ name: 'regulation_id' })
  regulation: TradeRegulationEntity;

  @ManyToOne(() => TradePartyEntity, p => p.complianceChecks)
  @JoinColumn({ name: 'party_id' })
  party: TradePartyEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'screened_by' })
  screenedBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewed_by' })
  reviewedBy: User;
}

@Entity('trade_licenses')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'licenseNumber'])
@Index(['partyId', 'status'])
export class TradeLicenseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  licenseNumber: string;

  @Column({ length: 100 })
  licenseType: string;

  @Column({ type: 'enum', enum: LicenseStatus, default: LicenseStatus.DRAFT })
  status: LicenseStatus;

  @Column({ type: 'uuid', nullable: true })
  partyId: string;

  @Column({ type: 'jsonb', nullable: true })
  commodity: {
    hsCodes: string[];
    description: string;
    quantity: number;
    unit: string;
    value: { amount: number; currency: string };
    endUse: string;
    endUser?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  countries: {
    origin: string;
    destination: string;
    transit?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  conditions: Array<{
    condition: string;
    deadline?: string;
    status: 'pending' | 'met' | 'waived';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  documents: Array<{
    documentType: string;
    documentNumber: string;
    issueDate: string;
    expiryDate?: string;
    filePath: string;
  }>;

  @Column({ type: 'date', nullable: true })
  applicationDate: Date;

  @Column({ type: 'date', nullable: true })
  issueDate: Date;

  @Column({ type: 'date', nullable: true })
  expiryDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  fees: {
    applicationFee: { amount: number; currency: string };
    licenseFee: { amount: number; currency: string };
    renewalFee: { amount: number; currency: string };
    paid: boolean;
    paymentDate?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => TradePartyEntity)
  @JoinColumn({ name: 'party_id' })
  party: TradePartyEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;
}

@Entity('customs_declarations')
@Index(['organizationId', 'declarationNumber'])
@Index(['organizationId', 'status'])
@Index(['declarationDate', 'status'])
export class CustomsDeclarationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  declarationNumber: string;

  @Column({ length: 50 })
  declarationType: string;

  @Column({ type: 'enum', enum: DeclarationStatus, default: DeclarationStatus.DRAFT })
  status: DeclarationStatus;

  @Column({ type: 'uuid', nullable: true })
  partyId: string;

  @Column({ type: 'date' })
  declarationDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  transport: {
    mode: 'sea' | 'air' | 'road' | 'rail' | 'post' | 'fixed' | 'inland_waterway';
    vesselName?: string;
    voyageNumber?: string;
    containerNumbers?: string[];
    portOfLoading?: string;
    portOfDischarge?: string;
    placeOfDelivery?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  items: Array<{
    lineNumber: number;
    hsCode: string;
    description: string;
    quantity: number;
    unit: string;
    netWeight: number;
    grossWeight: number;
    value: { amount: number; currency: string };
    statisticalValue?: { amount: number; currency: string };
    originCountry: string;
    preferentialOrigin?: boolean;
    licenseNumbers?: string[];
    additionalCodes?: string[];
  }>;

  @Column({ type: 'jsonb', nullable: true })
  totals: {
    totalValue: { amount: number; currency: string };
    totalNetWeight: number;
    totalGrossWeight: number;
    totalLines: number;
    dutyPayable: { amount: number; currency: string };
    taxPayable: { amount: number; currency: string };
    feesPayable: { amount: number; currency: string };
  };

  @Column({ type: 'jsonb', nullable: true })
  documents: Array<{
    documentType: string;
    documentNumber: string;
    filePath: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  submittedAt: Date;

  @Column({ nullable: true })
  acceptedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => TradePartyEntity)
  @JoinColumn({ name: 'party_id' })
  party: TradePartyEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;
}

@Entity('trade_agreements')
@Index(['organizationId', 'agreementType'])
export class TradeAgreementEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  code: string;

  @Column({ length: 255 })
  name: string;

  @Column({ length: 50 })
  agreementType: string;

  @Column({ type: 'jsonb' })
  parties: Array<{
    country: string;
    role: 'reporter' | 'partner';
    status: 'active' | 'pending' | 'suspended';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  rulesOfOrigin: {
    type: 'wholly_obtained' | 'substantial_transformation' | 'value_added' | 'change_in_tariff_classification' | 'specific_processing';
    criteria: string;
    toleranceRule?: string;
    cumulation?: 'bilateral' | 'diagonal' | 'full';
    deMinimis?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  preferentialRates: Array<{
    hsCode: string;
    baseRate: number;
    preferentialRate: number;
    stagingCategory?: string;
    conditions?: string;
  }>;

  @Column({ type: 'date', nullable: true })
  entryIntoForce: Date;

  @Column({ type: 'date', nullable: true })
  expiryDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;
}

@Entity('sanctions_lists')
@Index(['listName', 'version'])
export class SanctionsListEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  listName: string;

  @Column({ length: 50 })
  version: string;

  @Column({ length: 50 })
  source: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'date' })
  effectiveDate: Date;

  @Column({ type: 'date', nullable: true })
  expiryDate: Date;

  @Column({ type: 'jsonb' })
  entries: Array<{
    entityId: string;
    entityType: 'individual' | 'entity' | 'vessel' | 'aircraft';
    name: string;
    aliases: string[];
    addresses: Array<{
      street: string;
      city: string;
      state: string;
      country: string;
      postalCode: string;
    }>;
    identifiers: Array<{
      type: 'passport' | 'national_id' | 'tax_id' | 'registration_number' | 'imo' | 'call_sign';
      value: string;
      country: string;
    }>;
    programs: string[];
    remarks: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('preferential_origin_calculations')
@Index(['organizationId', 'productId'])
export class PreferentialOriginCalculationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  productId: string;

  @Column({ length: 100 })
  hsCode: string;

  @Column({ length: 255 })
  productDescription: string;

  @Column({ type: 'jsonb' })
  agreement: {
    code: string;
    name: string;
    partnerCountry: string;
  };

  @Column({ type: 'jsonb' })
  billOfMaterials: Array<{
    materialHsCode: string;
    materialDescription: string;
    origin: 'originating' | 'non_originating' | 'unknown';
    value: { amount: number; currency: string };
    weight?: number;
    quantity?: number;
    unit?: string;
  }>;

  @Column({ type: 'jsonb' })
  calculation: {
    method: 'value_added' | 'change_in_tariff' | 'change_in_tariff_classification' | 'substantial_transformation' | 'specific_processing' | 'wholly_obtained';
    originatingValue: number;
    nonOriginatingValue: number;
    totalValue: number;
    valueAddedPercentage: number;
    requiredThreshold: number;
    qualifies: boolean;
    deMinimisApplied: boolean;
    cumulationApplied: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  supportingDocuments: Array<{
    documentType: string;
    documentNumber: string;
    filePath: string;
  }>;

  @Column({ type: 'enum', enum: ['draft', 'calculated', 'verified', 'certified'], default: 'draft' })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  calculatedById: string;

  @Column({ type: 'uuid', nullable: true })
  verifiedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  verifiedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'calculated_by' })
  calculatedBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'verified_by' })
  verifiedBy: User;
}
