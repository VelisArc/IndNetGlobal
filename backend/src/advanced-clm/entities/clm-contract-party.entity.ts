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
import { ClmContract } from './clm-contract.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum PartyRole {
  COUNTERPARTY = 'counterparty',
  SUPPLIER = 'supplier',
  CUSTOMER = 'customer',
  PARTNER = 'partner',
  SUBCONTRACTOR = 'subcontractor',
  GUARANTOR = 'guarantor',
  WITNESS = 'witness',
  NOTARY = 'notary',
  LEGAL_REPRESENTATIVE = 'legal_representative',
  AUTHORIZED_SIGNATORY = 'authorized_signatory',
  BENEFICIARY = 'beneficiary',
  THIRD_PARTY = 'third_party',
}

export enum PartyType {
  ORGANIZATION = 'organization',
  INDIVIDUAL = 'individual',
  GOVERNMENT = 'government',
  ENTITY = 'entity',
}

export enum PartyStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  PENDING_VERIFICATION = 'pending_verification',
  VERIFIED = 'verified',
  REJECTED = 'rejected',
  TERMINATED = 'terminated',
}

@Entity('clm_contract_parties')
@Index(['contractId', 'role'])
@Index(['organizationId'])
@Index(['externalId'])
export class ClmContractParty {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  contractId: string;

  @ManyToOne(() => ClmContract, (c) => c.parties, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: ClmContract;

  @Column({ type: 'uuid', nullable: true })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'simple-enum',
    enum: PartyRole,
    default: PartyRole.COUNTERPARTY,
  })
  role: PartyRole;

  @Column({
    type: 'simple-enum',
    enum: PartyType,
    default: PartyType.ORGANIZATION,
  })
  type: PartyType;

  @Column({
    type: 'simple-enum',
    enum: PartyStatus,
    default: PartyStatus.ACTIVE,
  })
  status: PartyStatus;

  @Column({ length: 255 })
  legalName: string;

  @Column({ length: 255, nullable: true })
  tradingName: string;

  @Column({ length: 100, nullable: true })
  registrationNumber: string;

  @Column({ length: 100, nullable: true })
  taxId: string;

  @Column({ length: 100, nullable: true })
  vatNumber: string;

  @Column({ type: 'simple-json', default: '{}' })
  address: {
    line1: string;
    line2: string | null;
    city: string;
    state: string | null;
    postalCode: string;
    country: string;
    isRegisteredAddress: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  contacts: Array<{
    id: string;
    name: string;
    title: string;
    email: string;
    phone: string;
    mobile: string | null;
    role: string;
    isPrimary: boolean;
    isSignatory: boolean;
    signingAuthority: 'full' | 'limited' | 'none';
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  banking: {
    bankName: string | null;
    accountName: string | null;
    accountNumber: string | null;
    routingNumber: string | null;
    swift: string | null;
    iban: string | null;
    currency: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  legal: {
    jurisdiction: string | null;
    governingLaw: string | null;
    legalForm: string | null;
    incorporationDate: string | null;
    parentCompany: string | null;
    ultimateBeneficialOwners: Array<{
      name: string;
      percentage: number;
      nationality: string;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  compliance: {
    kycStatus: 'not_started' | 'in_progress' | 'completed' | 'expired' | 'rejected';
    kycCompletedAt: string | null;
    kycExpiresAt: string | null;
    amlStatus: 'clear' | 'flagged' | 'under_review';
    sanctionsScreening: 'clear' | 'match' | 'not_screened';
    pepStatus: 'none' | 'pep' | 'close_associate';
    adverseMedia: 'none' | 'low' | 'medium' | 'high';
    certifications: Array<{
      name: string;
      issuer: string;
      issuedAt: string;
      expiresAt: string | null;
      documentUrl: string | null;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  signature: {
    required: boolean;
    order: number;
    method: 'esign' | 'wet_ink' | 'digital_certificate' | 'witnessed' | 'notarized';
    status: 'not_required' | 'pending' | 'signed' | 'declined' | 'expired';
    signedAt: string | null;
    signedBy: string | null;
    signatureUrl: string | null;
    certificateDetails: Record<string, unknown> | null;
    witness: {
      required: boolean;
      name: string | null;
      email: string | null;
      signedAt: string | null;
    } | null;
  };

  @Column({ type: 'text', nullable: true })
  externalId: string;

  @Column({ type: 'text', nullable: true })
  externalSystem: string;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}