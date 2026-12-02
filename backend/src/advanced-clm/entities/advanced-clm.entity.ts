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
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';

export enum ContractType {
  MASTER_SERVICE_AGREEMENT = 'master_service_agreement',
  STATEMENT_OF_WORK = 'statement_of_work',
  PURCHASE_AGREEMENT = 'purchase_agreement',
  SUPPLY_AGREEMENT = 'supply_agreement',
  NDA = 'nda',
  LICENSING = 'licensing',
  PARTNERSHIP = 'partnership',
  EMPLOYMENT = 'employment',
  LEASE = 'lease',
  LOAN = 'loan',
  INSURANCE = 'insurance',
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
  RENEWED = 'renewed',
  ARCHIVED = 'archived',
}

export enum ClauseType {
  TERMINATION = 'termination',
  PAYMENT = 'payment',
  DELIVERY = 'delivery',
  WARRANTY = 'warranty',
  INDEMNIFICATION = 'indemnification',
  CONFIDENTIALITY = 'confidentiality',
  IP_OWNERSHIP = 'ip_ownership',
  LIMITATION_OF_LIABILITY = 'limitation_of_liability',
  FORCE_MAJEURE = 'force_majeure',
  GOVERNING_LAW = 'governing_law',
  DISPUTE_RESOLUTION = 'dispute_resolution',
  RENEWAL = 'renewal',
  AMENDMENT = 'amendment',
  ASSIGNMENT = 'assignment',
  COMPLIANCE = 'compliance',
  DATA_PROTECTION = 'data_protection',
  SERVICE_LEVELS = 'service_levels',
  PENALTIES = 'penalties',
  CUSTOM = 'custom',
}

export enum ObligationType {
  DELIVERABLE = 'deliverable',
  PAYMENT = 'payment',
  REPORTING = 'reporting',
  COMPLIANCE = 'compliance',
  MEETING = 'meeting',
  APPROVAL = 'approval',
  NOTIFICATION = 'notification',
  RENEWAL = 'renewal',
  AUDIT = 'audit',
  INSURANCE = 'insurance',
  CERTIFICATION = 'certification',
  CUSTOM = 'custom',
}

export enum ObligationStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  OVERDUE = 'overdue',
  WAIVED = 'waived',
  BREACHED = 'breached',
}

export enum ApprovalStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  CHANGES_REQUESTED = 'changes_requested',
}

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum ContractPartyRole {
  COUNTERPARTY = 'counterparty',
  GUARANTOR = 'guarantor',
  WITNESS = 'witness',
  NOTARY = 'notary',
  LEGAL_COUNSEL = 'legal_counsel',
  APPROVER = 'approver',
  SIGNER = 'signer',
  BENEFICIARY = 'beneficiary',
}

@Entity('clm_contracts')
@Index(['organization_id', 'contract_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'counterparty_id'])
@Index(['organization_id', 'effective_date', 'expiration_date'])
export class CLMContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100, unique: true })
  contract_number: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ContractType,
  })
  type: ContractType;

  @Column({
    type: 'simple-enum',
    enum: ContractStatus,
    default: ContractStatus.DRAFT,
  })
  status: ContractStatus;

  @Column({ type: 'uuid', nullable: true })
  counterparty_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'counterparty_id' })
  counterparty: SupplierProfile;

  @Column({ type: 'simple-json', nullable: true })
  counterparty_info: {
    name: string;
    legal_name?: string;
    address?: string;
    contact_person?: string;
    contact_email?: string;
    contact_phone?: string;
    tax_id?: string;
    registration_number?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  our_party_info: {
    legal_entity: string;
    address: string;
    contact_person: string;
    contact_email: string;
    signing_authority: string;
  };

  @Column({ nullable: true })
  effective_date: Date;

  @Column({ nullable: true })
  expiration_date: Date;

  @Column({ nullable: true })
  auto_renewal: boolean;

  @Column({ type: 'int', nullable: true })
  renewal_notice_days: number;

  @Column({ type: 'int', nullable: true })
  renewal_term_months: number;

  @Column({ type: 'simple-json', nullable: true })
  value: {
    amount: number;
    currency: string;
    payment_terms?: string;
    billing_frequency?: 'monthly' | 'quarterly' | 'annually' | 'milestone' | 'one_time';
    price_adjustment_clause?: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  governing_law: {
    jurisdiction: string;
    venue?: string;
    arbitration?: boolean;
    arbitration_rules?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  template_id: string;

  @Column({ type: 'simple-json', nullable: true })
  template_version: string;

  @Column({ type: 'simple-json', nullable: true })
  clauses: Array<{
    id: string;
    type: ClauseType;
    title: string;
    content: string;
    order: number;
    is_standard: boolean;
    risk_level: RiskLevel;
    variables?: Record<string, any>;
    dependencies?: string[];
    approvals?: Array<{
      role: string;
      status: ApprovalStatus;
      comments?: string;
      approved_by?: string;
      approved_at?: string;
    }>;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  obligations: Array<{
    id: string;
    type: ObligationType;
    title: string;
    description: string;
    responsible_party: 'us' | 'counterparty' | 'both';
    responsible_user_id?: string;
    due_date: string;
    frequency?: 'once' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annually';
    status: ObligationStatus;
    clause_id?: string;
    metadata?: Record<string, any>;
    reminders?: Array<{
      days_before: number;
      sent: boolean;
      sent_at?: string;
    }>;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  milestones: Array<{
    id: string;
    name: string;
    description: string;
    due_date: string;
    status: 'pending' | 'completed' | 'delayed' | 'cancelled';
    completed_at?: string;
    deliverables?: string[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  approval_workflow: {
    steps: Array<{
      id: string;
      name: string;
      role: string;
      users?: string[];
      groups?: string[];
      order: number;
      status: ApprovalStatus;
      required: boolean;
      deadline_days?: number;
      approved_by?: string;
      approved_at?: string;
      comments?: string;
    }>;
    current_step: number;
    overall_status: ApprovalStatus;
  };

  @Column({ type: 'simple-json', nullable: true })
  risk_assessment: {
    overall_risk: RiskLevel;
    factors: Array<{
      category: string;
      risk_level: RiskLevel;
      description: string;
      mitigation?: string;
    }>;
    financial_exposure?: number;
    compliance_gaps?: string[];
    assessed_at: string;
    assessed_by: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  signatures: Array<{
    party_role: ContractPartyRole;
    party_name: string;
    signer_name: string;
    signer_title: string;
    signer_email: string;
    signed_at: string;
    signature_method: 'digital' | 'wet_ink' | 'clickwrap' | 'esign';
    signature_image_url?: string;
    certificate_id?: string;
    ip_address?: string;
    user_agent?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  documents: Array<{
    id: string;
    name: string;
    type: 'contract' | 'amendment' | 'exhibit' | 'schedule' | 'attachment' | 'correspondence';
    version: string;
    file_url: string;
    file_size: number;
    checksum: string;
    uploaded_by: string;
    uploaded_at: string;
    description?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  versions: Array<{
    version: string;
    created_at: string;
    created_by: string;
    changes_summary: string;
    document_id: string;
    is_current: boolean;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  amendments: Array<{
    id: string;
    title: string;
    description: string;
    effective_date: string;
    status: ContractStatus;
    document_id: string;
    approved_by: string;
    approved_at: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  related_contracts: Array<{
    contract_id: string;
    relationship_type: 'parent' | 'child' | 'amendment' | 'renewal' | 'replacement' | 'related';
  }>;

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ type: 'simple-json', nullable: true })
  custom_fields: Record<string, any>;

  @Column({ nullable: true })
  signed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  signed_by_id: string;

  @Column({ nullable: true })
  activated_at: Date;

  @Column({ type: 'uuid', nullable: true })
  activated_by_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('clm_contract_templates')
@Index(['organization_id', 'name', 'version'], { unique: true })
@Index(['organization_id', 'type', 'is_active'])
export class CLMContractTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50 })
  version: string;

  @Column({
    type: 'simple-enum',
    enum: ContractType,
  })
  type: ContractType;

  @Column({ type: 'simple-json' })
  content: {
    sections: Array<{
      id: string;
      title: string;
      content: string;
      order: number;
      is_required: boolean;
      variables: Array<{
        name: string;
        type: 'text' | 'number' | 'date' | 'boolean' | 'select' | 'multiselect';
        label: string;
        default_value?: any;
        options?: string[];
        validation?: Record<string, any>;
        required: boolean;
        description?: string;
      }>;
      conditional_logic?: Record<string, any>;
    }>;
    standard_clauses: Array<{
      id: string;
      type: ClauseType;
      title: string;
      content: string;
      is_mandatory: boolean;
      risk_level: RiskLevel;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  approval_workflow_template: {
    steps: Array<{
      name: string;
      role: string;
      order: number;
      required: boolean;
      deadline_days?: number;
    }>;
  };

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: false })
  is_system_template: boolean;

  @Column({ type: 'int', default: 0 })
  usage_count: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: {
    author?: string;
    department?: string;
    jurisdiction?: string;
    language?: string;
    tags?: string[];
  };

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('clm_contract_approvals')
@Index(['organization_id', 'contract_id'])
@Index(['organization_id', 'approver_id', 'status'])
export class CLMContractApproval {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  contract_id: string;

  @ManyToOne(() => CLMContract)
  @JoinColumn({ name: 'contract_id' })
  contract: CLMContract;

  @Column({ type: 'uuid' })
  approver_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approver_id' })
  approver: User;

  @Column({ length: 100 })
  step_name: string;

  @Column({ type: 'int' })
  step_order: number;

  @Column({
    type: 'simple-enum',
    enum: ApprovalStatus,
    default: ApprovalStatus.PENDING,
  })
  status: ApprovalStatus;

  @Column({ type: 'text', nullable: true })
  comments: string;

  @Column({ nullable: true })
  due_date: Date;

  @Column({ nullable: true })
  decided_at: Date;

  @Column({ type: 'uuid', nullable: true })
  delegated_to_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'delegated_to_id' })
  delegated_to: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('clm_obligation_tracking')
@Index(['organization_id', 'contract_id'])
@Index(['organization_id', 'responsible_user_id', 'status'])
@Index(['organization_id', 'due_date', 'status'])
export class CLMObligationTracking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  contract_id: string;

  @ManyToOne(() => CLMContract)
  @JoinColumn({ name: 'contract_id' })
  contract: CLMContract;

  @Column({ length: 100 })
  obligation_id: string;

  @Column({
    type: 'simple-enum',
    enum: ObligationType,
  })
  type: ObligationType;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ObligationStatus,
    default: ObligationStatus.PENDING,
  })
  status: ObligationStatus;

  @Column({ nullable: true })
  due_date: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  responsible_user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'responsible_user_id' })
  responsible_user: User;

  @Column({ nullable: true })
  completed_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'completed_by_id' })
  completed_by: User;

  @Column({ type: 'simple-json', nullable: true })
  evidence: Array<{
    type: 'document' | 'link' | 'note' | 'approval';
    reference: string;
    description?: string;
    uploaded_at: string;
    uploaded_by: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  reminders_sent: Array<{
    type: 'email' | 'in_app' | 'slack' | 'sms';
    sent_at: string;
    sent_to: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  escalation: {
    level: number;
    escalated_to: string;
    escalated_at: string;
    reason: string;
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('clm_contract_analytics')
@Index(['organization_id', 'date'])
@Index(['organization_id', 'contract_id'])
export class CLMContractAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: Date })
  date: Date;

  @Column({ type: 'uuid', nullable: true })
  contract_id: string;

  @ManyToOne(() => CLMContract)
  @JoinColumn({ name: 'contract_id' })
  contract: CLMContract;

  @Column({ type: 'int', default: 0 })
  contracts_created: number;

  @Column({ type: 'int', default: 0 })
  contracts_signed: number;

  @Column({ type: 'int', default: 0 })
  contracts_expired: number;

  @Column({ type: 'int', default: 0 })
  contracts_renewed: number;

  @Column({ type: 'int', default: 0 })
  contracts_terminated: number;

  @Column({ type: 'decimal', precision: 20, scale: 2, default: 0 })
  total_contract_value: number;

  @Column({ type: 'decimal', precision: 20, scale: 2, default: 0 })
  active_contract_value: number;

  @Column({ type: 'int', default: 0 })
  obligations_due: number;

  @Column({ type: 'int', default: 0 })
  obligations_completed: number;

  @Column({ type: 'int', default: 0 })
  obligations_overdue: number;

  @Column({ type: 'int', default: 0 })
  average_cycle_time_days: number;

  @Column({ type: 'simple-json', nullable: true })
  by_type: Record<string, {
    count: number;
    value: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  by_status: Record<string, number>;

  @Column({ type: 'simple-json', nullable: true })
  by_counterparty: Record<string, {
    count: number;
    value: number;
  }>;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('clm_clause_library')
@Index(['organization_id', 'type'])
@Index(['organization_id', 'is_active'])
export class CLMClauseLibrary {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({
    type: 'simple-enum',
    enum: ClauseType,
  })
  type: ClauseType;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'simple-json', nullable: true })
  variables: Array<{
    name: string;
    type: 'text' | 'number' | 'date' | 'boolean' | 'select' | 'multiselect';
    label: string;
    default_value?: any;
    options?: string[];
    required: boolean;
  }>;

  @Column({
    type: 'simple-enum',
    enum: RiskLevel,
    default: RiskLevel.MEDIUM,
  })
  risk_level: RiskLevel;

  @Column({ type: 'text', nullable: true })
  guidance_notes: string;

  @Column({ type: 'simple-json', nullable: true })
  fallback_options: Array<{
    name: string;
    content: string;
    when_to_use: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  related_clauses: string[];

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: false })
  is_standard: boolean;

  @Column({ type: 'int', default: 0 })
  usage_count: number;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('clm_e_signature_requests')
@Index(['organization_id', 'contract_id'])
@Index(['organization_id', 'status'])
@Index(['recipient_email', 'status'])
export class CLMESignatureRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  contract_id: string;

  @ManyToOne(() => CLMContract)
  @JoinColumn({ name: 'contract_id' })
  contract: CLMContract;

  @Column({ length: 100 })
  envelope_id: string;

  @Column({ type: 'varchar', length: 100 })
  provider: 'docusign' | 'adobe_sign' | 'hellosign' | 'pandadoc' | 'internal';

  @Column({ type: 'simple-json' })
  recipients: Array<{
    email: string;
    name: string;
    role: ContractPartyRole;
    routing_order: number;
    authentication?: 'email' | 'sms' | 'knowledge' | 'id_check';
    access_code?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  documents: Array<{
    document_id: string;
    name: string;
    pages: number;
    sign_here_tabs: Array<{
      page: number;
      x: number;
      y: number;
      recipient_index: number;
    }>;
  }>;

  @Column({ type: 'varchar', default: 'created' })
  status: 'created' | 'sent' | 'delivered' | 'signed' | 'completed' | 'declined' | 'voided' | 'expired';

  @Column({ nullable: true })
  sent_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ nullable: true })
  expired_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  completion_data: {
    signed_documents: Array<{
      document_id: string;
      signed_by: string;
      signed_at: string;
      ip_address: string;
    }>;
    audit_trail: string;
    certificate_of_completion: string;
  };

  @Column({ type: 'text', nullable: true })
  decline_reason: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('clm_contract_ai_analysis')
@Index(['organization_id', 'contract_id'])
export class CLMContractAIAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  contract_id: string;

  @ManyToOne(() => CLMContract)
  @JoinColumn({ name: 'contract_id' })
  contract: CLMContract;

  @Column({ type: 'simple-json' })
  analysis: {
    summary: string;
    key_terms: Array<{
      term: string;
      value: string;
      clause_reference: string;
    }>;
    risks: Array<{
      category: string;
      severity: RiskLevel;
      description: string;
      clause_reference: string;
      recommendation: string;
    }>;
    obligations_extracted: Array<{
      description: string;
      responsible_party: string;
      due_date?: string;
      frequency?: string;
    }>;
    missing_clauses: Array<{
      clause_type: ClauseType;
      reason: string;
      severity: RiskLevel;
    }>;
    unusual_terms: Array<{
      clause_reference: string;
      term: string;
      concern: string;
    }>;
    compliance_check: Array<{
      regulation: string;
      status: 'compliant' | 'non_compliant' | 'needs_review';
      details: string;
    }>;
    negotiation_points: Array<{
      clause_reference: string;
      current_term: string;
      suggested_term: string;
      rationale: string;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  model_info: {
    model_name: string;
    model_version: string;
    confidence_score: number;
    processing_time_ms: number;
  };

  @Column({ nullable: true })
  analyzed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  requested_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'requested_by_id' })
  requested_by: User;

  @CreateDateColumn()
  created_at: Date;
}
