import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { ContractEntity } from './contract.entity';
import { ContractClauseEntity } from './contract-clause.entity';

export enum TemplateCategory {
  STANDARD = 'standard',
  MASTER = 'master',
  ADDENDUM = 'addendum',
  AMENDMENT = 'amendment',
  RIDER = 'rider',
  EXHIBIT = 'exhibit',
  SCHEDULE = 'schedule',
}

export interface TemplateStructure {
  sections: Array<{
    id: string;
    title: string;
    order: number;
    required: boolean;
    clauses: string[]; // Clause IDs
    conditions?: Array<{
      field: string;
      operator: string;
      value: any;
    }>;
  }>;
  variables: Array<{
    id: string;
    name: string;
    type: 'text' | 'number' | 'date' | 'boolean' | 'select' | 'currency' | 'percentage';
    label: string;
    description?: string;
    required: boolean;
    defaultValue?: any;
    validation?: {
      pattern?: string;
      min?: number;
      max?: number;
      options?: string[];
    };
    dependencies?: string[];
  }>;
  conditionalLogic: Array<{
    if: { field: string; operator: string; value: any };
    then: { show?: string[]; hide?: string[]; require?: string[] };
  }>;
}

export interface TemplateMetadata {
  jurisdiction: string;
  governingLaw: string;
  language: string;
  version: string;
  lastReviewed: string;
  reviewedBy: string;
  approvalWorkflow?: string;
  relatedTemplates: string[];
  deprecatedTemplates: string[];
}

@Entity('contract_templates')
@Index(['organizationId', 'category'])
@Index(['organizationId', 'isActive'])
@Index(['contractType', 'category'])
export class ContractTemplateEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', nullable: true })
  organizationId: string;

  @Column()
  name: string;

  @Column({ name: 'contract_type' })
  contractType: string;

  @Column({ type: 'enum', enum: TemplateCategory, default: TemplateCategory.STANDARD })
  category: TemplateCategory;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  structure: TemplateStructure;

  @Column({ type: 'jsonb', nullable: true })
  metadata: TemplateMetadata;

  @Column({ type: 'jsonb', nullable: true })
  defaultValues: Record<string, any>;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @Column({ name: 'is_system', default: false })
  isSystem: boolean;

  @Column({ name: 'version', default: '1.0.0' })
  version: string;

  @Column({ name: 'previous_version_id', nullable: true })
  previousVersionId: string;

  @Column({ name: 'usage_count', default: 0 })
  usageCount: number;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @Column({ name: 'approved_by', nullable: true })
  approvedBy: string;

  @Column({ name: 'approved_at', type: 'timestamptz', nullable: true })
  approvedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => ContractEntity, (contract) => contract.template)
  contracts: ContractEntity[];

  @OneToMany(() => ContractClauseEntity, (clause) => clause.template)
  clauses: ContractClauseEntity[];
}
