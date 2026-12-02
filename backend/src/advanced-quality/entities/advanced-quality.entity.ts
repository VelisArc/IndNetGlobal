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
import { Product } from '../../catalog/entities/product.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';

export enum FMEAType {
  DESIGN = 'design',
  PROCESS = 'process',
  SYSTEM = 'system',
  SERVICE = 'service',
  SOFTWARE = 'software',
}

export enum FMEAStatus {
  DRAFT = 'draft',
  IN_PROGRESS = 'in_progress',
  REVIEW = 'review',
  APPROVED = 'approved',
  RELEASED = 'released',
  ARCHIVED = 'archived',
}

export enum SeverityClassification {
  NO_EFFECT = 1,
  VERY_MINOR = 2,
  MINOR = 3,
  LOW = 4,
  MODERATE = 5,
  HIGH = 6,
  VERY_HIGH = 7,
  HAZARDOUS_WARNING = 8,
  HAZARDOUS_NO_WARNING = 9,
  VERY_HAZARDOUS = 10,
}

export enum OccurrenceClassification {
  REMOTE = 1,
  VERY_LOW = 2,
  LOW = 3,
  MODERATELY_LOW = 4,
  MEDIUM = 5,
  MODERATELY_HIGH = 6,
  HIGH = 7,
  VERY_HIGH = 8,
  ALMOST_CERTAIN = 9,
  CERTAIN = 10,
}

export enum DetectionClassification {
  ALMOST_CERTAIN = 1,
  VERY_HIGH = 2,
  HIGH = 3,
  MODERATELY_HIGH = 4,
  MEDIUM = 5,
  MODERATELY_LOW = 6,
  LOW = 7,
  VERY_LOW = 8,
  REMOTE = 9,
  ABSOLUTELY_UNCERTAIN = 10,
}

export enum APQPPhase {
  PLANNING = 'planning',
  PRODUCT_DESIGN = 'product_design',
  PROCESS_DESIGN = 'process_design',
  PRODUCT_PROCESS_VALIDATION = 'product_process_validation',
  PRODUCTION = 'production',
  FEEDBACK = 'feedback',
}

export enum APQPStatus {
  NOT_STARTED = 'not_started',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  ON_HOLD = 'on_hold',
  CANCELLED = 'cancelled',
}

export enum PPAPLevel {
  LEVEL_1 = 1, // Part Submission Warrant (PSW) only
  LEVEL_2 = 2, // PSW with product samples and limited supporting data
  LEVEL_3 = 3, // PSW with product samples and complete supporting data
  LEVEL_4 = 4, // PSW and other requirements as defined by the customer
  LEVEL_5 = 5, // PSW with product samples and complete supporting data reviewed at supplier's manufacturing location
}

export enum PPAPStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  CONDITIONAL = 'conditional',
  RESUBMITTED = 'resubmitted',
}

export enum ControlPlanType {
  PROTOTYPE = 'prototype',
  PRE_LAUNCH = 'pre_launch',
  PRODUCTION = 'production',
}

export enum MSAStudyType {
  GAGE_RR_CROSSED = 'gage_rr_crossed',
  GAGE_RR_NESTED = 'gage_rr_nested',
  ATTRIBUTE_AGREEMENT = 'attribute_agreement',
  LINEARITY = 'linearity',
  BIAS = 'bias',
  STABILITY = 'stability',
}

export enum CapabilityIndexType {
  CP = 'cp',
  CPK = 'cpk',
  PP = 'pp',
  PPK = 'ppk',
  CPM = 'cpm',
}

@Entity('fmea_analyses')
@Index(['organization_id', 'name', 'version'], { unique: true })
@Index(['organization_id', 'type'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'product_id'])
export class FMEAAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: FMEAType,
  })
  type: FMEAType;

  @Column({ type: 'uuid', nullable: true })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'simple-json', nullable: true })
  scope: {
    system_boundary?: string;
    functions?: string[];
    interfaces?: string[];
    operating_conditions?: Record<string, any>;
    assumptions?: string[];
    limitations?: string[];
  };

  @Column({
    type: 'simple-enum',
    enum: FMEAStatus,
    default: FMEAStatus.DRAFT,
  })
  status: FMEAStatus;

  @Column({ type: 'simple-json' })
  team: Array<{
    user_id: string;
    name: string;
    role: 'facilitator' | 'design_engineer' | 'process_engineer' | 'quality_engineer' | 'reliability_engineer' | 'manufacturing_engineer' | 'supplier_rep' | 'customer_rep' | 'subject_matter_expert';
    department: string;
    responsibilities: string[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  header: {
    drawing_number?: string;
    drawing_revision?: string;
    part_number?: string;
    part_name?: string;
    model_year?: string;
    key_date?: Date;
    core_team?: string[];
    approval_signatures?: Array<{
      role: string;
      name: string;
      signature: string;
      date: Date;
    }>;
  };

  @Column({ type: 'int', default: 0 })
  total_functions: number;

  @Column({ type: 'int', default: 0 })
  total_failure_modes: number;

  @Column({ type: 'int', default: 0 })
  high_rpn_count: number; // RPN > threshold

  @Column({ type: 'int', default: 0 })
  actions_open: number;

  @Column({ type: 'int', default: 0 })
  actions_completed: number;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ nullable: true })
  approved_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('fmea_functions')
@Index(['organization_id', 'fmea_id'])
@Index(['organization_id', 'function_number'])
export class FMEAFunction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  fmea_id: string;

  @ManyToOne(() => FMEAAnalysis)
  @JoinColumn({ name: 'fmea_id' })
  fmea: FMEAAnalysis;

  @Column({ length: 50 })
  function_number: string;

  @Column({ length: 200 })
  function_name: string;

  @Column({ type: 'text', nullable: true })
  function_description: string;

  @Column({ type: 'text', nullable: true })
  requirements: string;

  @Column({ type: 'simple-json', nullable: true })
  characteristics: {
    input?: string[];
    output?: string[];
    interfaces?: string[];
    parameters?: Record<string, any>;
  };

  @Column({ type: 'int' })
  sort_order: number;

  @Column({ type: 'uuid', nullable: true })
  parent_function_id: string;

  @ManyToOne(() => FMEAFunction)
  @JoinColumn({ name: 'parent_function_id' })
  parent_function: FMEAFunction;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('fmea_failure_modes')
@Index(['organization_id', 'fmea_id'])
@Index(['organization_id', 'function_id'])
export class FMEAFailureMode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  fmea_id: string;

  @ManyToOne(() => FMEAAnalysis)
  @JoinColumn({ name: 'fmea_id' })
  fmea: FMEAAnalysis;

  @Column({ type: 'uuid' })
  function_id: string;

  @ManyToOne(() => FMEAFunction)
  @JoinColumn({ name: 'function_id' })
  function: FMEAFunction;

  @Column({ length: 50 })
  failure_mode_number: string;

  @Column({ length: 200 })
  failure_mode_name: string;

  @Column({ type: 'text' })
  failure_mode_description: string;

  @Column({ type: 'text', nullable: true })
  failure_effect_local: string;

  @Column({ type: 'text', nullable: true })
  failure_effect_next_level: string;

  @Column({ type: 'text', nullable: true })
  failure_effect_end_user: string;

  @Column({
    type: 'simple-enum',
    enum: SeverityClassification,
  })
  severity: SeverityClassification;

  @Column({ type: 'text', nullable: true })
  severity_justification: string;

  @Column({ type: 'text', nullable: true })
  failure_cause: string;

  @Column({
    type: 'simple-enum',
    enum: OccurrenceClassification,
  })
  occurrence: OccurrenceClassification;

  @Column({ type: 'text', nullable: true })
  occurrence_justification: string;

  @Column({ type: 'text', nullable: true })
  current_prevention_controls: string;

  @Column({ type: 'text', nullable: true })
  current_detection_controls: string;

  @Column({
    type: 'simple-enum',
    enum: DetectionClassification,
  })
  detection: DetectionClassification;

  @Column({ type: 'text', nullable: true })
  detection_justification: string;

  @Column({ type: 'int' })
  rpn: number; // severity * occurrence * detection

  @Column({ type: 'int', nullable: true })
  ap: number; // Action Priority (new AIAG-VDA)

  @Column({ type: 'boolean', default: false })
  is_critical: boolean; // Safety or regulatory critical

  @Column({ type: 'boolean', default: false })
  is_key_characteristic: boolean;

  @Column({ type: 'simple-json', nullable: true })
  recommended_actions: Array<{
    action_id: string;
    description: string;
    responsible: string;
    target_date: Date;
    status: 'open' | 'in_progress' | 'completed' | 'cancelled';
    action_type: 'prevention' | 'detection' | 'both';
    severity_after?: SeverityClassification;
    occurrence_after?: OccurrenceClassification;
    detection_after?: DetectionClassification;
    rpn_after?: number;
    ap_after?: number;
    completion_date?: Date;
    verification_method?: string;
    evidence?: string[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  action_results: Array<{
    action_id: string;
    implemented: boolean;
    implementation_date?: Date;
    severity_new?: SeverityClassification;
    occurrence_new?: OccurrenceClassification;
    detection_new?: DetectionClassification;
    rpn_new?: number;
    ap_new?: number;
    verification_evidence?: string[];
  }>;

  @Column({ type: 'int' })
  sort_order: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('apqp_projects')
@Index(['organization_id', 'name'])
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'supplier_id'])
export class APQPProject {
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

  @Column({ type: 'uuid', nullable: true })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'uuid', nullable: true })
  fmea_design_id: string;

  @ManyToOne(() => FMEAAnalysis)
  @JoinColumn({ name: 'fmea_design_id' })
  fmea_design: FMEAAnalysis;

  @Column({ type: 'uuid', nullable: true })
  fmea_process_id: string;

  @ManyToOne(() => FMEAAnalysis)
  @JoinColumn({ name: 'fmea_process_id' })
  fmea_process: FMEAAnalysis;

  @Column({ type: 'simple-json' })
  phases: Record<APQPPhase, {
    status: APQPStatus;
    start_date?: Date;
    end_date?: Date;
    completion_percentage: number;
    deliverables: Array<{
      id: string;
      name: string;
      description?: string;
      responsible: string;
      due_date: Date;
      status: 'pending' | 'in_progress' | 'completed' | 'overdue' | 'na';
      completion_date?: Date;
      evidence?: string[];
      reviewer?: string;
      review_date?: Date;
      review_status?: 'approved' | 'rejected' | 'conditional';
      review_comments?: string;
    }>;
    gate_review?: {
      scheduled_date?: Date;
      actual_date?: Date;
      status: 'pending' | 'passed' | 'failed' | 'conditional';
      attendees: string[];
      minutes?: string;
      action_items?: Array<{ description: string; responsible: string; due_date: Date; status: string }>;
    };
  }>;

  @Column({ type: 'simple-json', nullable: true })
  milestones: Array<{
    id: string;
    name: string;
    phase: APQPPhase;
    planned_date: Date;
    actual_date?: Date;
    status: 'pending' | 'achieved' | 'delayed' | 'at_risk';
    dependencies?: string[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  risk_assessment: {
    overall_risk: 'low' | 'medium' | 'high' | 'critical';
    risk_factors: Array<{
      factor: string;
      impact: 'low' | 'medium' | 'high';
      likelihood: 'low' | 'medium' | 'high';
      mitigation: string;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  customer_requirements: {
    customer_name: string;
    customer_contact: string;
    part_number: string;
    part_name: string;
    annual_volume: number;
    sample_size: number;
    special_requirements: string[];
    apqp_requirements: string[];
    ppap_level_required: PPAPLevel;
    submission_date: Date;
  };

  @Column({ type: 'simple-json', nullable: true })
  team: Array<{
    user_id: string;
    name: string;
    role: string;
    phase_responsibilities: APQPPhase[];
  }>;

  @Column({ type: 'varchar', default: 'not_started' })
  overall_status: 'not_started' | 'in_progress' | 'completed' | 'on_hold' | 'cancelled';

  @Column({ type: 'int', default: 0 })
  overall_completion_percentage: number;

  @Column({ nullable: true })
  target_production_date: Date;

  @Column({ nullable: true })
  actual_production_date: Date;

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

@Entity('ppap_submissions')
@Index(['organization_id', 'apqp_project_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'ppap_level'])
export class PPAPSubmission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  apqp_project_id: string;

  @ManyToOne(() => APQPProject)
  @JoinColumn({ name: 'apqp_project_id' })
  apqp_project: APQPProject;

  @Column({ length: 100 })
  submission_number: string;

  @Column({ length: 50 })
  version: string;

  @Column({
    type: 'simple-enum',
    enum: PPAPLevel,
  })
  ppap_level: PPAPLevel;

  @Column({
    type: 'simple-enum',
    enum: PPAPStatus,
    default: PPAPStatus.DRAFT,
  })
  status: PPAPStatus;

  @Column({ type: 'simple-json' })
  elements: Record<string, {
    element_number: number;
    element_name: string;
    required_for_level: number[];
    status: 'not_applicable' | 'pending' | 'in_progress' | 'completed' | 'submitted';
    completion_date?: Date;
    documents: Array<{
      document_id: string;
      document_name: string;
      document_type: string;
      file_path?: string;
      file_size?: number;
      mime_type?: string;
      uploaded_by: string;
      uploaded_at: Date;
    }>;
    reviewer?: string;
    review_date?: Date;
    review_status?: 'approved' | 'rejected' | 'conditional';
    review_comments?: string;
    deviation?: {
      description: string;
      disposition: 'accept_as_is' | 'rework' | 'scrap' | 'use_as_is';
      authorization?: string;
      authorization_date?: Date;
    };
  }>;

  @Column({ type: 'simple-json', nullable: true })
  psw: {
    part_number: string;
    part_name: string;
    part_revision: string;
    drawing_number: string;
    drawing_revision: string;
    purchase_order: string;
    supplier_name: string;
    supplier_code: string;
    manufacturer_name: string;
    manufacturer_code: string;
    customer_name: string;
    customer_code: string;
    submission_reason: 'initial' | 'engineering_change' | 'tooling_change' | 'correction' | 'additional_data' | 'other';
    submission_date: Date;
    psw_number: string;
    authorized_signature: string;
    authorized_name: string;
    authorized_title: string;
    authorized_date: Date;
    quality_manager_signature?: string;
    quality_manager_name?: string;
    quality_manager_date?: Date;
  };

  @Column({ type: 'simple-json', nullable: true })
  dimensional_results: {
    sample_size: number;
    characteristics_measured: number;
    characteristics_passed: number;
    characteristics_failed: number;
    cpk_results: Array<{
      characteristic: string;
      specification: { nominal: number; upper: number; lower: number; unit: string };
      sample_results: number[];
      statistics: { mean: number; std_dev: number; cp: number; cpk: number; pp: number; ppk: number };
      status: 'pass' | 'fail';
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  material_performance_results: {
    tests_conducted: Array<{
      test_name: string;
      specification: string;
      result: string;
      status: 'pass' | 'fail';
      lab_name: string;
      lab_certification?: string;
      test_date: Date;
      report_number: string;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  functional_testing_results: {
    test_plan_reference: string;
    tests_executed: number;
    tests_passed: number;
    tests_failed: number;
    test_results: Array<{
      test_case: string;
      expected_result: string;
      actual_result: string;
      status: 'pass' | 'fail';
      evidence?: string;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  control_plan_reference: {
    control_plan_id: string;
    control_plan_version: string;
    control_plan_type: ControlPlanType;
  };

  @Column({ type: 'simple-json', nullable: true })
  msa_results: {
    studies: Array<{
      study_id: string;
      study_type: MSAStudyType;
      characteristic: string;
      gage_name: string;
      gage_type: string;
      gage_resolution: number;
      appraisers: number;
      trials: number;
      parts: number;
      results: {
        grr_percentage?: number;
        ndc?: number;
        percent_tolerance?: number;
        percent_process_variation?: number;
        bias?: number;
        linearity?: number;
        stability?: number;
        kappa?: number;
        effectiveness?: number;
      };
      status: 'acceptable' | 'marginal' | 'unacceptable';
      study_date: Date;
      conducted_by: string;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  process_capability: {
    studies: Array<{
      characteristic: string;
      specification: { nominal: number; upper: number; lower: number; unit: string };
      sample_size: number;
      data_points: number[];
      statistics: {
        mean: number;
        std_dev: number;
        cp: number;
        cpk: number;
        pp: number;
        ppk: number;
        cpm?: number;
      };
      indices: CapabilityIndexType[];
      status: 'capable' | 'marginal' | 'not_capable';
      study_date: Date;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  appearance_approval: {
    master_sample_available: boolean;
    master_sample_location?: string;
    boundary_samples_available: boolean;
    appearance_approved: boolean;
    approved_by?: string;
    approval_date?: Date;
  };

  @Column({ type: 'simple-json', nullable: true })
  sample_products: {
    quantity_submitted: number;
    storage_location: string;
    identification: string;
    retention_period: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  checking_aids: {
    checking_aid_list: Array<{
      aid_number: string;
      aid_name: string;
      aid_type: string;
      calibration_status: string;
      calibration_due_date: Date;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  customer_specific_requirements: {
    requirements: Array<{
      requirement_id: string;
      description: string;
      status: 'met' | 'not_met' | 'partial';
      evidence?: string;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  records_of_compliance: {
    documents: Array<{
      document_id: string;
      document_name: string;
      requirement_reference: string;
      status: 'available' | 'pending' | 'not_applicable';
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  submission_log: Array<{
    version: string;
    submitted_at: Date;
    submitted_by: string;
    status: PPAPStatus;
    reviewer?: string;
    review_date?: Date;
    comments?: string;
  }>;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ nullable: true })
  submitted_at: Date;

  @Column({ type: 'uuid', nullable: true })
  submitted_by_id: string;

  @Column({ nullable: true })
  reviewed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('control_plans')
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'status'])
export class ControlPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  fmea_process_id: string;

  @ManyToOne(() => FMEAAnalysis)
  @JoinColumn({ name: 'fmea_process_id' })
  fmea_process: FMEAAnalysis;

  @Column({ length: 100 })
  control_plan_number: string;

  @Column({ length: 50 })
  version: string;

  @Column({
    type: 'simple-enum',
    enum: ControlPlanType,
  })
  type: ControlPlanType;

  @Column({ type: 'varchar', default: 'draft' })
  status: 'draft' | 'review' | 'approved' | 'released' | 'obsolete';

  @Column({ type: 'simple-json' })
  header: {
    part_number: string;
    part_name: string;
    supplier_name: string;
    supplier_code: string;
    customer_name: string;
    customer_code: string;
    process_description: string;
    key_contact: string;
    phone: string;
    email: string;
    date_prepared: Date;
    date_revised?: Date;
    revision_level: string;
    revision_description?: string;
  };

  @Column({ type: 'simple-json' })
  characteristics: Array<{
    item_number: number;
    process_step: string;
    process_number: string;
    machine_device_tooling: string;
    characteristic_number: string;
    characteristic_description: string;
    specification: {
      nominal?: number;
      upper_limit?: number;
      lower_limit?: number;
      unit?: string;
      tolerance_type?: 'dimensional' | 'visual' | 'functional' | 'material' | 'documentation';
    };
    evaluation_measurement_technique: string;
    sample_size: number;
    sample_frequency: string;
    control_method: string;
    reaction_plan: string;
    responsible: string;
    special_characteristic_classification?: 'critical' | 'significant' | 'key' | 'none';
    cpk_ppk_required?: boolean;
    linkage_to_fmea?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  special_characteristics: Array<{
    characteristic_number: string;
    classification: 'critical' | 'significant' | 'key';
    symbol: string;
    control_requirements: string;
    monitoring_frequency: string;
    reaction_plan: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  approval_signatures: Array<{
    role: string;
    name: string;
    signature: string;
    date: Date;
  }>;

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

@Entity('msa_studies')
@Index(['organization_id', 'control_plan_id'])
@Index(['organization_id', 'study_type'])
@Index(['organization_id', 'status'])
export class MSAStudy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  control_plan_id: string;

  @ManyToOne(() => ControlPlan)
  @JoinColumn({ name: 'control_plan_id' })
  control_plan: ControlPlan;

  @Column({ length: 100 })
  study_number: string;

  @Column({
    type: 'simple-enum',
    enum: MSAStudyType,
  })
  study_type: MSAStudyType;

  @Column({ length: 200 })
  characteristic_name: string;

  @Column({ type: 'text', nullable: true })
  characteristic_description: string;

  @Column({ type: 'simple-json' })
  gage_information: {
    gage_name: string;
    gage_type: string;
    gage_id: string;
    manufacturer: string;
    model: string;
    serial_number: string;
    resolution: number;
    range: { min: number; max: number; unit: string };
    calibration_status: string;
    calibration_date: Date;
    calibration_due_date: Date;
    calibration_certificate?: string;
  };

  @Column({ type: 'simple-json' })
  study_design: {
    appraisers: Array<{ id: string; name: string }>;
    parts: Array<{ id: string; name: string; reference_value?: number }>;
    trials: number;
    random_order: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  raw_data: Record<string, number[]>; // appraiser -> part -> trials

  @Column({ type: 'simple-json', nullable: true })
  results: {
    // ANOVA results
    anova?: {
      source: string;
      df: number;
      ss: number;
      ms: number;
      f: number;
      p_value: number;
    }[];
    // Variance components
    variance_components: {
      total_variation: number;
      part_variation: number;
      appraiser_variation: number;
      interaction_variation?: number;
      equipment_variation: number;
      grr: number;
    };
    // GRR metrics
    grr_percentage: number;
    ndc: number;
    percent_tolerance: number;
    percent_process_variation: number;
    // Attribute agreement analysis
    kappa?: number;
    effectiveness?: number;
    miss_rate?: number;
    false_alarm_rate?: number;
    // Bias/Linearity/Stability
    bias?: number;
    bias_percentage?: number;
    linearity?: number;
    linearity_percentage?: number;
    stability?: number;
  };

  @Column({ type: 'varchar', default: 'in_progress' })
  status: 'in_progress' | 'completed' | 'approved' | 'rejected';

  @Column({ type: 'simple-json', nullable: true })
  conclusion: {
    status: 'acceptable' | 'marginal' | 'unacceptable';
    recommendation: string;
    action_required?: string;
    follow_up_date?: Date;
  };

  @Column({ type: 'uuid', nullable: true })
  conducted_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'conducted_by_id' })
  conducted_by: User;

  @Column({ nullable: true })
  conducted_at: Date;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ nullable: true })
  approved_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('process_capability_studies')
@Index(['organization_id', 'control_plan_id'])
@Index(['organization_id', 'status'])
export class ProcessCapabilityStudy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  control_plan_id: string;

  @ManyToOne(() => ControlPlan)
  @JoinColumn({ name: 'control_plan_id' })
  control_plan: ControlPlan;

  @Column({ length: 100 })
  study_number: string;

  @Column({ length: 200 })
  characteristic_name: string;

  @Column({ type: 'text', nullable: true })
  characteristic_description: string;

  @Column({ type: 'simple-json' })
  specification: {
    nominal: number;
    upper_limit: number;
    lower_limit: number;
    unit: string;
  };

  @Column({ type: 'simple-json' })
  sample_data: {
    sample_size: number;
    data_points: number[];
    collection_period: { start: Date; end: Date };
    subgroup_size?: number;
    subgroup_count?: number;
  };

  @Column({ type: 'simple-json' })
  statistics: {
    mean: number;
    std_dev: number;
    std_dev_within?: number;
    std_dev_between?: number;
    min: number;
    max: number;
    range: number;
    // Capability indices
    cp: number;
    cpk: number;
    cpku: number;
    cpkl: number;
    pp: number;
    ppk: number;
    ppku: number;
    ppkl: number;
    cpm?: number;
    // Performance
    z_bench: number;
    z_lt: number;
    z_st: number;
    dpmo: number;
    ppm: number;
    yield: number;
    rt_yield: number;
    // Normality
    normality_test: {
      test: 'anderson_darling' | 'shapiro_wilk' | 'kolmogorov_smirnov';
      statistic: number;
      p_value: number;
      is_normal: boolean;
    };
    // Stability
    stability: {
      in_control: boolean;
      rules_violated: string[];
    };
  };

  @Column({ type: 'varchar', default: 'in_progress' })
  status: 'in_progress' | 'completed' | 'approved' | 'rejected';
  @Column({ type: 'simple-json', nullable: true })
  conclusion: {
    overall_assessment: 'capable' | 'marginal' | 'not_capable';
    cpk_assessment: 'capable' | 'marginal' | 'not_capable';
    ppk_assessment: 'capable' | 'marginal' | 'not_capable';
    recommendations: string[];
    action_plan?: string;
  };

  @Column({ type: 'uuid', nullable: true })
  conducted_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'conducted_by_id' })
  conducted_by: User;

  @Column({ nullable: true })
  conducted_at: Date;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ nullable: true })
  approved_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('advanced_quality_kpis')
@Index(['organization_id', 'kpi_type'])
@Index(['organization_id', 'period_start'])
export class AdvancedQualityKPI {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: [
    'fmea_coverage',
    'fmea_rpn_reduction',
    'apqp_on_time_delivery',
    'ppap_first_time_approval_rate',
    'control_plan_effectiveness',
    'msa_acceptable_rate',
    'process_capability_index',
    'scrap_rate',
    'rework_rate',
    'customer_ppm',
    'warranty_claims',
    'cost_of_poor_quality',
    'first_pass_yield',
    'rolled_throughput_yield',
    'supplier_quality_rating',
  ] })
  kpi_type: string;

  @Column({ length: 100 })
  kpi_name: string;

  @Column({ type: 'decimal', precision: 15, scale: 4 })
  value: number;

  @Column({ length: 50 })
  unit: string;

  @Column()
  period_start: Date;

  @Column()
  period_end: Date;

  @Column({ type: 'simple-json', nullable: true })
  breakdown: Record<string, number>;

  @Column({ type: 'simple-json', nullable: true })
  targets: {
    target_value: number;
    target_date: Date;
    baseline_value?: number;
    trend?: 'improving' | 'stable' | 'declining';
  };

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

export const AdvancedQualityEntities = [
  FMEAAnalysis,
  FMEAFunction,
  FMEAFailureMode,
  APQPProject,
  PPAPSubmission,
  ControlPlan,
  MSAStudy,
  ProcessCapabilityStudy,
  AdvancedQualityKPI,
  Product,
  SupplierProfile,
];