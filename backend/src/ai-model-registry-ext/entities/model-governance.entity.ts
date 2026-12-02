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

import { ModelEntity } from '../../ai-model-registry/entities/model.entity';

export enum ComplianceFramework {
  GDPR = 'gdpr',
  HIPAA = 'hipaa',
  SOC2 = 'soc2',
  ISO27001 = 'iso27001',
  PCI_DSS = 'pci_dss',
  ML_PERF = 'ml_perf',
  EU_AI_ACT = 'eu_ai_act',
  CUSTOM = 'custom',
}

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum ExplainabilityMethod {
  SHAP = 'shap',
  LIME = 'lime',
  FEATURE_IMPORTANCE = 'feature_importance',
  SALIENCY_MAPS = 'saliency_maps',
  COUNTERFACTUALS = 'counterfactuals',
  INTEGRATED_GRADIENTS = 'integrated_gradients',
  GRADIENT_SHAP = 'gradient_shap',
  NONE = 'none',
}

@Entity('model_governance_requirements')
@Index(['organization_id', 'model_id'])
export class ModelGovernanceRequirement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  model_id: string;

  @Column({ type: 'enum', enum: ComplianceFramework, array: true })
  compliance_frameworks: ComplianceFramework[];

  @Column({ type: 'enum', enum: RiskLevel })
  risk_level: RiskLevel;

  @Column({ type: 'jsonb', nullable: true })
  fairness_requirements: {
    bias_metrics_required: string[];
    protected_attributes: string[];
    fairness_threshold: number;
    audit_frequency_days: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  explainability_config: {
    required: boolean;
    methods: ExplainabilityMethod[];
    frequency: 'always' | 'on_demand' | 'never';
    output_format: 'json' | 'visualization' | 'report';
  };

  @Column({ type: 'jsonb', nullable: true })
  security_requirements: {
    encryption_in_transit: boolean;
    encryption_at_rest: boolean;
    authentication_required: boolean;
    authorization_scopes: string[];
    audit_logging_enabled: boolean;
    data_retention_days: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  version_control: {
    version_bump_required: string[];
    changelog_required: boolean;
    changelog_types: string[];
  };

  @Column({ type: 'timestamp', nullable: true })
  next_compliance_audit_at: Date;

  @Column({ type: 'text', nullable: true })
  compliance_notes: string;

  @Column({ type: 'jsonb', nullable: true })
  custom_requirements: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  requires_manual_approval: boolean;

  @Column({ type: 'jsonb', nullable: true })
  approval_workflow: {
    required_roles: string[];
    review_period_hours: number;
    escalation_path: string[];
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => ModelEntity, { nullable: false })
  @JoinColumn({ name: 'model_id' })
  model: ModelEntity;
}

@Entity('model_compliance_audit')
@Index(['organization_id', 'model_id', 'audit_type', 'audit_date'])
export class ModelComplianceAudit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  model_id: string;

  @Column({ type: 'enum', enum: ComplianceFramework })
  @Index()
  audit_type: ComplianceFramework;

  @Column({ type: 'timestamp' })
  @Index()
  audit_date: Date;

  @Column({ type: 'enum', enum: RiskLevel, nullable: true })
  assessed_risk_level: RiskLevel | null;

  @Column({ type: 'jsonb' })
  audit_results: {
    checks_passed: number;
    checks_failed: number;
    total_checks: number;
    failed_checks: Array<{
      check_name: string;
      severity: 'low' | 'medium' | 'high' | 'critical';
      description: string;
      remediation: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  compliance_artifacts: {
    artifact_type: string;
    url: string;
    uploaded_by: string;
    uploaded_at: Date;
  }[];

  @Column({ type: 'text', nullable: true })
  auditor_name: string;

  @Column({ type: 'text', nullable: true })
  auditor_notes: string;

  @Column({ type: 'enum', enum: RiskLevel, default: RiskLevel.LOW })
  overall_compliance_status: RiskLevel;

  @Column({ type: 'timestamp', nullable: true })
  next_audit_due: Date;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => ModelEntity, { nullable: false })
  @JoinColumn({ name: 'model_id' })
  model: ModelEntity;
}

@Entity('model_access_log')
@Index(['organization_id', 'model_id', 'user_id', 'access_time'])
export class ModelAccessLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  model_id: string;

  @Column({ type: 'uuid' })
  @Index()
  user_id: string;

  @Column({ type: 'text' })
  action: string; // 'inference', 'deployment', 'training', 'access', 'update', 'delete'

  @Column({ type: 'text', nullable: true })
  resource_id: string; // version_id, deployment_id, etc.

  @Column({ type: 'jsonb', nullable: true })
  request_payload: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  response_metadata: Record<string, any>;

  @Column({ type: 'ip-address', nullable: true })
  ip_address: string;

  @Column({ type: 'text', nullable: true })
  user_agent: string;

  @Column({ type: 'text', nullable: true })
  session_id: string;

  @Column({ type: 'timestamp' })
  @Index()
  access_time: Date;

  @Column({ type: 'int', nullable: true })
  duration_ms: number;

  @Column({ type: 'boolean', default: false })
  success: boolean;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'jsonb', nullable: true })
  tags: Record<string, any>;

  @ManyToOne(() => ModelEntity, { nullable: false })
  @JoinColumn({ name: 'model_id' })
  model: ModelEntity;
}