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
  OneToOne,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ContractType {
  MSA = 'msa',
  NDA = 'nda',
  SOW = 'sow',
  PURCHASE_AGREEMENT = 'purchase_agreement',
  SUPPLIER_AGREEMENT = 'supplier_agreement',
  SERVICE_AGREEMENT = 'service_agreement',
  LICENSE_AGREEMENT = 'license_agreement',
  PARTNERSHIP_AGREEMENT = 'partnership_agreement',
  EMPLOYMENT_AGREEMENT = 'employment_agreement',
  CONSULTING_AGREEMENT = 'consulting_agreement',
  LEASE_AGREEMENT = 'lease_agreement',
  LOAN_AGREEMENT = 'loan_agreement',
  INSURANCE_POLICY = 'insurance_policy',
  CUSTOM = 'custom',
}

export enum ContractStatus {
  DRAFT = 'draft',
  UNDER_REVIEW = 'under_review',
  NEGOTIATION = 'negotiation',
  APPROVED = 'approved',
  SIGNED = 'signed',
  ACTIVE = 'active',
  EXPIRED = 'expired',
  TERMINATED = 'terminated',
  ARCHIVED = 'archived',
  REJECTED = 'rejected',
}

export enum ContractRiskLevel {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  NEGLIGIBLE = 'negligible',
}

export enum ClauseType {
  PARTIES = 'parties',
  DEFINITIONS = 'definitions',
  SCOPE = 'scope',
  TERM = 'term',
  TERMINATION = 'termination',
  PAYMENT_TERMS = 'payment_terms',
  DELIVERY = 'delivery',
  WARRANTIES = 'warranties',
  INDEMNIFICATION = 'indemnification',
  LIMITATION_OF_LIABILITY = 'limitation_of_liability',
  CONFIDENTIALITY = 'confidentiality',
  INTELLECTUAL_PROPERTY = 'intellectual_property',
  DATA_PROTECTION = 'data_protection',
  FORCE_MAJEURE = 'force_majeure',
  DISPUTE_RESOLUTION = 'dispute_resolution',
  GOVERNING_LAW = 'governing_law',
  ASSIGNMENT = 'assignment',
  AMENDMENT = 'amendment',
  NOTICES = 'notices',
  INSURANCE = 'insurance',
  COMPLIANCE = 'compliance',
  AUDIT_RIGHTS = 'audit_rights',
  SERVICE_LEVELS = 'service_levels',
  PENALTIES = 'penalties',
  RENEWAL = 'renewal',
  CUSTOM = 'custom',
}

export enum NegotiationStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COUNTER_OFFER = 'counter_offer',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  WITHDRAWN = 'withdrawn',
}

export enum ApprovalStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  CHANGES_REQUESTED = 'changes_requested',
}

export enum SignatureStatus {
  PENDING = 'pending',
  SIGNED = 'signed',
  DECLINED = 'declined',
  EXPIRED = 'expired',
}

@Entity('gci_contracts')
@Index(['organizationId', 'contractNumber'], { unique: true })
@Index(['organizationId', 'status', 'createdAt'])
@Index(['organizationId', 'counterpartyId', 'status'])
@Index(['organizationId', 'contractType', 'status'])
export class GCIContractEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'contract_number', length: 100 })
  contractNumber: string;

  @Column({ name: 'title', length: 500 })
  title: string;

  @Column({ name: 'contract_type', type: 'simple-enum', enum: ContractType })
  contractType: ContractType;

  @Column({ name: 'status', type: 'simple-enum', enum: ContractStatus, default: ContractStatus.DRAFT })
  status: ContractStatus;

  @Column({ name: 'counterparty_id', type: 'uuid', nullable: true })
  counterpartyId: string;

  @Column({ name: 'counterparty_name', length: 255 })
  counterpartyName: string;

  @Column({ name: 'counterparty_contact', type: 'simple-json', nullable: true })
  counterpartyContact: Record<string, any>;

  @Column({ name: 'our_entity_id', type: 'uuid', nullable: true })
  ourEntityId: string;

  @Column({ name: 'our_entity_name', length: 255 })
  ourEntityName: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'effective_date', type: Date, nullable: true })
  effectiveDate: Date;

  @Column({ name: 'expiration_date', type: Date, nullable: true })
  expirationDate: Date;

  @Column({ name: 'auto_renewal', type: 'boolean', default: false })
  autoRenewal: boolean;

  @Column({ name: 'renewal_notice_days', type: 'int', default: 30 })
  renewalNoticeDays: number;

  @Column({ name: 'governing_law', length: 100, nullable: true })
  governingLaw: string;

  @Column({ name: 'jurisdiction', length: 100, nullable: true })
  jurisdiction: string;

  @Column({ name: 'currency', length: 3, default: 'USD' })
  currency: string;

  @Column({ name: 'total_value', type: 'decimal', precision: 18, scale: 2, nullable: true })
  totalValue: number;

  @Column({ name: 'payment_terms', length: 255, nullable: true })
  paymentTerms: string;

  @Column({ name: 'risk_level', type: 'simple-enum', enum: ContractRiskLevel, default: ContractRiskLevel.LOW })
  riskLevel: ContractRiskLevel;

  @Column({ name: 'risk_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  riskScore: number;

  @Column({ name: 'ai_analysis', type: 'simple-json', nullable: true })
  aiAnalysis: {
    summary?: string;
    keyTerms?: Array<{ clause: string; term: string; risk: ContractRiskLevel; notes: string }>;
    missingClauses?: ClauseType[];
    unusualClauses?: Array<{ clause: string; description: string; risk: ContractRiskLevel }>;
    complianceGaps?: Array<{ regulation: string; gap: string; severity: ContractRiskLevel }>;
    negotiationPoints?: Array<{ clause: string; suggestion: string; priority: 'high' | 'medium' | 'low' }>;
    benchmarkComparison?: Record<string, any>;
  };

  @Column({ name: 'metadata', type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ name: 'owned_by', type: 'uuid', nullable: true })
  ownedBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owned_by' })
  owner: User;

  @OneToMany(() => GCIContractVersionEntity, version => version.contract)
  versions: GCIContractVersionEntity[];

  @OneToMany(() => GCIContractClauseEntity, clause => clause.contract)
  clauses: GCIContractClauseEntity[];

  @OneToMany(() => GCINegotiationEntity, negotiation => negotiation.contract)
  negotiations: GCINegotiationEntity[];

  @OneToMany(() => GCIApprovalEntity, approval => approval.contract)
  approvals: GCIApprovalEntity[];

  @OneToMany(() => GCISignatureEntity, signature => signature.contract)
  signatures: GCISignatureEntity[];

  @OneToMany(() => GCIObligationEntity, obligation => obligation.contract)
  obligations: GCIObligationEntity[];

  @OneToMany(() => GCIAmendmentEntity, amendment => amendment.contract)
  amendments: GCIAmendmentEntity[];
}

@Entity('gci_contract_versions')
@Index(['contractId', 'versionNumber'], { unique: true })
export class GCIContractVersionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'contract_id', type: 'uuid' })
  contractId: string;

  @ManyToOne(() => GCIContractEntity, contract => contract.versions)
  @JoinColumn({ name: 'contract_id' })
  contract: GCIContractEntity;

  @Column({ name: 'version_number', type: 'int' })
  versionNumber: number;

  @Column({ name: 'content', type: 'text' })
  content: string;

  @Column({ name: 'content_hash', length: 64 })
  contentHash: string;

  @Column({ name: 'change_summary', type: 'text', nullable: true })
  changeSummary: string;

  @Column({ name: 'changed_by', type: 'uuid' })
  changedBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'changed_by' })
  changer: User;

  @Column({ name: 'is_current', type: 'boolean', default: false })
  isCurrent: boolean;

  @Column({ name: 'ai_generated', type: 'boolean', default: false })
  aiGenerated: boolean;

  @Column({ name: 'generation_prompt', type: 'text', nullable: true })
  generationPrompt: string;

  @Column({ name: 'model_used', length: 255, nullable: true })
  modelUsed: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('gci_contract_clauses')
@Index(['contractId', 'clauseType', 'orderIndex'])
export class GCIContractClauseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'contract_id', type: 'uuid' })
  contractId: string;

  @ManyToOne(() => GCIContractEntity, contract => contract.clauses)
  @JoinColumn({ name: 'contract_id' })
  contract: GCIContractEntity;

  @Column({ name: 'clause_type', type: 'simple-enum', enum: ClauseType })
  clauseType: ClauseType;

  @Column({ name: 'title', length: 255 })
  title: string;

  @Column({ name: 'content', type: 'text' })
  content: string;

  @Column({ name: 'order_index', type: 'int', default: 0 })
  orderIndex: number;

  @Column({ name: 'is_standard', type: 'boolean', default: false })
  isStandard: boolean;

  @Column({ name: 'risk_level', type: 'simple-enum', enum: ContractRiskLevel, default: ContractRiskLevel.LOW })
  riskLevel: ContractRiskLevel;

  @Column({ name: 'ai_analysis', type: 'simple-json', nullable: true })
  aiAnalysis: {
    summary?: string;
    keyPoints?: string[];
    risks?: Array<{ description: string; severity: ContractRiskLevel; mitigation: string }>;
    benchmarkDeviation?: number;
    suggestions?: string[];
  };

  @Column({ name: 'parent_clause_id', type: 'uuid', nullable: true })
  parentClauseId: string;

  @ManyToOne(() => GCIContractClauseEntity)
  @JoinColumn({ name: 'parent_clause_id' })
  parentClause: GCIContractClauseEntity;

  @OneToMany(() => GCIContractClauseEntity, clause => clause.parentClause)
  subClauses: GCIContractClauseEntity[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('gci_negotiations')
@Index(['contractId', 'status'])
@Index(['organizationId', 'counterpartyId', 'status'])
export class GCINegotiationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'contract_id', type: 'uuid' })
  contractId: string;

  @ManyToOne(() => GCIContractEntity, contract => contract.negotiations)
  @JoinColumn({ name: 'contract_id' })
  contract: GCIContractEntity;

  @Column({ name: 'counterparty_id', type: 'uuid' })
  counterpartyId: string;

  @Column({ name: 'counterparty_name', length: 255 })
  counterpartyName: string;

  @Column({ name: 'subject', length: 500 })
  subject: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'status', type: 'simple-enum', enum: NegotiationStatus, default: NegotiationStatus.PENDING })
  status: NegotiationStatus;

  @Column({ name: 'clause_id', type: 'uuid', nullable: true })
  clauseId: string;

  @ManyToOne(() => GCIContractClauseEntity)
  @JoinColumn({ name: 'clause_id' })
  clause: GCIContractClauseEntity;

  @Column({ name: 'our_position', type: 'text', nullable: true })
  ourPosition: string;

  @Column({ name: 'their_position', type: 'text', nullable: true })
  theirPosition: string;

  @Column({ name: 'proposed_text', type: 'text', nullable: true })
  proposedText: string;

  @Column({ name: 'ai_suggested_text', type: 'text', nullable: true })
  aiSuggestedText: string;

  @Column({ name: 'ai_negotiation_strategy', type: 'simple-json', nullable: true })
  aiNegotiationStrategy: {
    approach: 'collaborative' | 'competitive' | 'compromise' | 'principled';
    keyArguments: string[];
    fallbackPositions: string[];
    walkAwayPoints: string[];
    concessions: Array<{ clause: string; concession: string; value: string }>;
  };

  @Column({ name: 'round_number', type: 'int', default: 1 })
  roundNumber: number;

  @Column({ name: 'initiated_by', type: 'uuid' })
  initiatedBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'initiated_by' })
  initiator: User;

  @Column({ name: 'assigned_to', type: 'uuid', nullable: true })
  assignedTo: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @Column({ name: 'due_date', type: Date, nullable: true })
  dueDate: Date;

  @Column({ name: 'resolved_at', type: Date, nullable: true })
  resolvedAt: Date;

  @Column({ name: 'resolution_summary', type: 'text', nullable: true })
  resolutionSummary: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => GCINegotiationMessageEntity, message => message.negotiation)
  messages: GCINegotiationMessageEntity[];
}

@Entity('gci_negotiation_messages')
@Index(['negotiationId', 'createdAt'])
export class GCINegotiationMessageEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'negotiation_id', type: 'uuid' })
  negotiationId: string;

  @ManyToOne(() => GCINegotiationEntity, negotiation => negotiation.messages)
  @JoinColumn({ name: 'negotiation_id' })
  negotiation: GCINegotiationEntity;

  @Column({ name: 'sender_id', type: 'uuid' })
  senderId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'sender_id' })
  sender: User;

  @Column({ name: 'sender_type', length: 50 })
  senderType: string; // 'internal' | 'counterparty' | 'ai'

  @Column({ name: 'message', type: 'text' })
  message: string;

  @Column({ name: 'attachments', type: 'simple-json', nullable: true })
  attachments: Array<{ name: string; url: string; type: string }>;

  @Column({ name: 'is_ai_generated', type: 'boolean', default: false })
  isAiGenerated: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('gci_approvals')
@Index(['contractId', 'status'])
@Index(['approverId', 'status'])
export class GCIApprovalEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'contract_id', type: 'uuid' })
  contractId: string;

  @ManyToOne(() => GCIContractEntity, contract => contract.approvals)
  @JoinColumn({ name: 'contract_id' })
  contract: GCIContractEntity;

  @Column({ name: 'approver_id', type: 'uuid' })
  approverId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approver_id' })
  approver: User;

  @Column({ name: 'approver_role', length: 100 })
  approverRole: string;

  @Column({ name: 'step_number', type: 'int' })
  stepNumber: number;

  @Column({ name: 'status', type: 'simple-enum', enum: ApprovalStatus, default: ApprovalStatus.PENDING })
  status: ApprovalStatus;

  @Column({ name: 'comments', type: 'text', nullable: true })
  comments: string;

  @Column({ name: 'approved_at', type: Date, nullable: true })
  approvedAt: Date;

  @Column({ name: 'delegated_to', type: 'uuid', nullable: true })
  delegatedTo: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'delegated_to' })
  delegate: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('gci_signatures')
@Index(['contractId', 'status'])
@Index(['signerId', 'status'])
export class GCISignatureEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'contract_id', type: 'uuid' })
  contractId: string;

  @ManyToOne(() => GCIContractEntity, contract => contract.signatures)
  @JoinColumn({ name: 'contract_id' })
  contract: GCIContractEntity;

  @Column({ name: 'signer_id', type: 'uuid' })
  signerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'signer_id' })
  signer: User;

  @Column({ name: 'signer_name', length: 255 })
  signerName: string;

  @Column({ name: 'signer_email', length: 255 })
  signerEmail: string;

  @Column({ name: 'signer_role', length: 100 })
  signerRole: string;

  @Column({ name: 'signature_type', length: 50, default: 'electronic' })
  signatureType: string;

  @Column({ name: 'status', type: 'simple-enum', enum: SignatureStatus, default: SignatureStatus.PENDING })
  status: SignatureStatus;

  @Column({ name: 'signed_at', type: Date, nullable: true })
  signedAt: Date;

  @Column({ name: 'ip_address', length: 45, nullable: true })
  ipAddress: string;

  @Column({ name: 'user_agent', type: 'text', nullable: true })
  userAgent: string;

  @Column({ name: 'signature_image_url', length: 500, nullable: true })
  signatureImageUrl: string;

  @Column({ name: 'certificate_data', type: 'simple-json', nullable: true })
  certificateData: Record<string, any>;

  @Column({ name: 'expires_at', type: Date, nullable: true })
  expiresAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('gci_obligations')
@Index(['contractId', 'status', 'dueDate'])
@Index(['organizationId', 'status', 'dueDate'])
export class GCIObligationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'contract_id', type: 'uuid' })
  contractId: string;

  @ManyToOne(() => GCIContractEntity, contract => contract.obligations)
  @JoinColumn({ name: 'contract_id' })
  contract: GCIContractEntity;

  @Column({ name: 'clause_id', type: 'uuid', nullable: true })
  clauseId: string;

  @ManyToOne(() => GCIContractClauseEntity)
  @JoinColumn({ name: 'clause_id' })
  clause: GCIContractClauseEntity;

  @Column({ name: 'title', length: 255 })
  title: string;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'obligation_type', length: 100 })
  obligationType: string; // 'delivery', 'payment', 'reporting', 'compliance', 'renewal', 'termination_notice'

  @Column({ name: 'party_responsible', length: 50 })
  partyResponsible: string; // 'us' | 'counterparty' | 'both'

  @Column({ name: 'counterparty_id', type: 'uuid', nullable: true })
  counterpartyId: string;

  @Column({ name: 'frequency', length: 50, nullable: true })
  frequency: string; // 'one_time', 'daily', 'weekly', 'monthly', 'quarterly', 'annually'

  @Column({ name: 'due_date', type: Date, nullable: true })
  dueDate: Date;

  @Column({ name: 'status', length: 50, default: 'pending' })
  status: string; // 'pending', 'in_progress', 'completed', 'overdue', 'waived', 'cancelled'

  @Column({ name: 'completed_at', type: Date, nullable: true })
  completedAt: Date;

  @Column({ name: 'completed_by', type: 'uuid', nullable: true })
  completedBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'completed_by' })
  completer: User;

  @Column({ name: 'evidence', type: 'simple-json', nullable: true })
  evidence: Record<string, any>;

  @Column({ name: 'reminder_sent', type: 'boolean', default: false })
  reminderSent: boolean;

  @Column({ name: 'reminder_days_before', type: 'int', default: 7 })
  reminderDaysBefore: number;

  @Column({ name: 'escalation_contact', type: 'uuid', nullable: true })
  escalationContact: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('gci_amendments')
@Index(['contractId', 'status'])
export class GCIAmendmentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'contract_id', type: 'uuid' })
  contractId: string;

  @ManyToOne(() => GCIContractEntity, contract => contract.amendments)
  @JoinColumn({ name: 'contract_id' })
  contract: GCIContractEntity;

  @Column({ name: 'amendment_number', type: 'int' })
  amendmentNumber: number;

  @Column({ name: 'title', length: 255 })
  title: string;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'changes', type: 'simple-json' })
  changes: Array<{
    clauseId: string;
    clauseTitle: string;
    changeType: 'add' | 'modify' | 'remove';
    oldText?: string;
    newText: string;
    reason: string;
  }>;

  @Column({ name: 'status', length: 50, default: 'draft' })
  status: string; // 'draft', 'under_review', 'approved', 'signed', 'rejected'

  @Column({ name: 'effective_date', type: Date, nullable: true })
  effectiveDate: Date;

  @Column({ name: 'signed_at', type: Date, nullable: true })
  signedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('gci_contract_templates')
@Index(['organizationId', 'name', 'version'], { unique: true })
@Index(['organizationId', 'contractType', 'isActive'])
export class GCIContractTemplateEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'version', type: 'int', default: 1 })
  version: number;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'contract_type', type: 'simple-enum', enum: ContractType })
  contractType: ContractType;

  @Column({ name: 'content', type: 'text' })
  content: string;

  @Column({ name: 'variables', type: 'simple-json', nullable: true })
  variables: Record<string, {
    type: string;
    label: string;
    description: string;
    required: boolean;
    default?: any;
    validation?: string;
    options?: string[];
  }>;

  @Column({ name: 'standard_clauses', type: 'simple-json', nullable: true })
  standardClauses: Array<{
    clauseType: ClauseType;
    title: string;
    content: string;
    isRequired: boolean;
    alternatives?: Array<{ title: string; content: string; condition?: string }>;
  }>;

  @Column({ name: 'ai_generation_prompt', type: 'text', nullable: true })
  aiGenerationPrompt: string;

  @Column({ name: 'approval_workflow', type: 'simple-json', nullable: true })
  approvalWorkflow: Array<{
    step: number;
    role: string;
    required: boolean;
    conditions?: string;
  }>;

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'is_system', type: 'boolean', default: false })
  isSystem: boolean;

  @Column({ name: 'usage_count', type: 'int', default: 0 })
  usageCount: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;
}

@Entity('gci_clause_library')
@Index(['organizationId', 'clauseType', 'isActive'])
export class GCIClauseLibraryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'clause_type', type: 'simple-enum', enum: ClauseType })
  clauseType: ClauseType;

  @Column({ name: 'title', length: 255 })
  title: string;

  @Column({ name: 'content', type: 'text' })
  content: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'risk_level', type: 'simple-enum', enum: ContractRiskLevel, default: ContractRiskLevel.LOW })
  riskLevel: ContractRiskLevel;

  @Column({ name: 'category', length: 100, nullable: true })
  category: string;

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'is_standard', type: 'boolean', default: true })
  isStandard: boolean;

  @Column({ name: 'is_fallback', type: 'boolean', default: false })
  isFallback: boolean;

  @Column({ name: 'jurisdiction', length: 100, nullable: true })
  jurisdiction: string;

  @Column({ name: 'governing_law', length: 100, nullable: true })
  governingLaw: string;

  @Column({ name: 'usage_count', type: 'int', default: 0 })
  usageCount: number;

  @Column({ name: 'ai_analysis', type: 'simple-json', nullable: true })
  aiAnalysis: {
    summary: string;
    keyPoints: string[];
    benchmarkScore: number;
  };

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;
}

@Entity('gci_ai_analysis_jobs')
@Index(['organizationId', 'status', 'createdAt'])
export class GCIAIAnalysisJobEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'contract_id', type: 'uuid' })
  contractId: string;

  @ManyToOne(() => GCIContractEntity)
  @JoinColumn({ name: 'contract_id' })
  contract: GCIContractEntity;

  @Column({ name: 'analysis_type', length: 100 })
  analysisType: string; // 'full', 'risk', 'compliance', 'benchmark', 'negotiation_prep'

  @Column({ name: 'status', length: 50, default: 'pending' })
  status: string; // 'pending', 'running', 'completed', 'failed'

  @Column({ name: 'input', type: 'simple-json', nullable: true })
  input: Record<string, any>;

  @Column({ name: 'result', type: 'simple-json', nullable: true })
  result: Record<string, any>;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'model_used', length: 255, nullable: true })
  modelUsed: string;

  @Column({ name: 'tokens_used', type: 'int', default: 0 })
  tokensUsed: number;

  @Column({ name: 'cost_usd', type: 'decimal', precision: 10, scale: 6, default: 0 })
  costUsd: number;

  @Column({ name: 'started_at', type: Date, nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', type: Date, nullable: true })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;
}

export const GCIEntities = [
  GCIContractEntity,
  GCIContractVersionEntity,
  GCIContractClauseEntity,
  GCINegotiationEntity,
  GCINegotiationMessageEntity,
  GCIApprovalEntity,
  GCISignatureEntity,
  GCIObligationEntity,
  GCIAmendmentEntity,
  GCIContractTemplateEntity,
  GCIClauseLibraryEntity,
  GCIAIAnalysisJobEntity,
];
