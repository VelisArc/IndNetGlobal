import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum IndustryVerticalType {
  HEALTHCARE = 'healthcare',
  AUTOMOTIVE = 'automotive',
  AEROSPACE = 'aerospace',
  MANUFACTURING = 'manufacturing',
  RETAIL = 'retail',
  WHOLESALE = 'wholesale',
  CONSTRUCTION = 'construction',
  ENERGY = 'energy',
  CHEMICALS = 'chemicals',
  FOOD_BEVERAGE = 'food_beverage',
  PHARMACEUTICALS = 'pharmaceuticals',
  ELECTRONICS = 'electronics',
  TEXTILES = 'textiles',
  LOGISTICS = 'logistics',
  TELECOMMUNICATIONS = 'telecommunications',
  FINANCIAL_SERVICES = 'financial_services',
  PUBLIC_SECTOR = 'public_sector',
  EDUCATION = 'education',
  AGRICULTURE = 'agriculture',
  MINING = 'mining',
  CUSTOM = 'custom',
}

export enum VerticalTemplateStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum ComplianceFrameworkType {
  FDA = 'fda',
  HIPAA = 'hipaa',
  ISO_13485 = 'iso_13485',
  ISO_9001 = 'iso_9001',
  ISO_14001 = 'iso_14001',
  ISO_27001 = 'iso_27001',
  IATF_16949 = 'iatf_16949',
  AS9100 = 'as9100',
  GDPR = 'gdpr',
  SOX = 'sox',
  PCI_DSS = 'pci_dss',
  CCPA = 'ccpa',
  NIST = 'nist',
  CMMC = 'cmmc',
  CUSTOM = 'custom',
}

@Entity('industry_vertical_template')
@Index(['industryType', 'status'])
@Index(['organizationId', 'industryType'])
export class IndustryVerticalTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  organizationId: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: IndustryVerticalType,
  })
  industryType: IndustryVerticalType;

  @Column({ length: 50, nullable: true })
  subIndustry: string;

  @Column({
    type: 'enum',
    enum: VerticalTemplateStatus,
    default: VerticalTemplateStatus.DRAFT,
  })
  status: VerticalTemplateStatus;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  defaultModules: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  workflowTemplates: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  documentTemplates: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  complianceFrameworks: ComplianceFrameworkType[];

  @Column({ type: 'jsonb', nullable: true })
  complianceRequirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  dataModelExtensions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  integrationPresets: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  reportingTemplates: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  dashboardTemplates: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  roleTemplates: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  permissionMatrix: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  approvalWorkflows: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  slaTemplates: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  riskTemplates: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  auditTemplates: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  localizationConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'uuid', nullable: true })
  parentTemplateId: string;

  @ManyToOne(() => IndustryVerticalTemplate, { nullable: true })
  @JoinColumn({ name: 'parent_template_id' })
  parentTemplate: IndustryVerticalTemplate;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  approvedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => VerticalDeployment, (d) => d.template)
  deployments: VerticalDeployment[];

  @OneToMany(() => VerticalModuleConfig, (m) => m.template)
  moduleConfigs: VerticalModuleConfig[];
}

@Entity('industry_vertical_module_config')
@Index(['templateId', 'moduleKey'], { unique: true })
export class VerticalModuleConfig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  templateId: string;

  @ManyToOne(() => IndustryVerticalTemplate, (t) => t.moduleConfigs)
  @JoinColumn({ name: 'template_id' })
  template: IndustryVerticalTemplate;

  @Column({ length: 100 })
  moduleKey: string;

  @Column({ length: 100 })
  moduleName: string;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  customFields: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  workflowOverrides: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  uiCustomizations: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('industry_vertical_deployment')
@Index(['templateId', 'status'])
@Index(['organizationId', 'status'])
export class VerticalDeployment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  templateId: string;

  @ManyToOne(() => IndustryVerticalTemplate, (t) => t.deployments)
  @JoinColumn({ name: 'template_id' })
  template: IndustryVerticalTemplate;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  deploymentName: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['pending', 'deploying', 'active', 'failed', 'rolled_back'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  customizations: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  enabledModules: string[];

  @Column({ type: 'jsonb', nullable: true })
  configurationOverrides: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  deploymentLog: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  deployedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  deployedById: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  rolledBackAt: Date;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('industry_vertical_compliance_mapping')
@Index(['templateId', 'frameworkType'], { unique: true })
export class VerticalComplianceMapping {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  templateId: string;

  @ManyToOne(() => IndustryVerticalTemplate)
  @JoinColumn({ name: 'template_id' })
  template: IndustryVerticalTemplate;

  @Column({
    type: 'enum',
    enum: ComplianceFrameworkType,
  })
  frameworkType: ComplianceFrameworkType;

  @Column({ length: 100 })
  frameworkName: string;

  @Column({ length: 50, nullable: true })
  version: string;

  @Column({ type: 'jsonb', nullable: true })
  requirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  controls: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  evidenceRequirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  auditFrequency: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isMandatory: boolean;

  @Column({ type: 'jsonb', nullable: true })
  implementationGuidance: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('industry_vertical_best_practice')
@Index(['templateId', 'category'])
export class VerticalBestPractice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  templateId: string;

  @ManyToOne(() => IndustryVerticalTemplate)
  @JoinColumn({ name: 'template_id' })
  template: IndustryVerticalTemplate;

  @Column({ length: 100 })
  category: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  implementationSteps: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  benefits: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  risks: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  kpis: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  relatedModules: string[];

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('industry_vertical_kpi')
@Index(['templateId', 'category'])
export class VerticalKPI {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  templateId: string;

  @ManyToOne(() => IndustryVerticalTemplate)
  @JoinColumn({ name: 'template_id' })
  template: IndustryVerticalTemplate;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  category: string;

  @Column({ length: 50 })
  unit: string;

  @Column({ type: 'jsonb', nullable: true })
  formula: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  thresholds: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  benchmarks: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  dataSources: string[];

  @Column({ type: 'int', default: 0 })
  frequency: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}