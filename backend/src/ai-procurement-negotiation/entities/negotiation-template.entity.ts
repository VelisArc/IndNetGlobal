import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { NegotiationStrategy } from './negotiation-strategy.entity';

export enum TemplateCategory {
  PRICE_NEGOTIATION = 'price_negotiation',
  VOLUME_DISCOUNT = 'volume_discount',
  CONTRACT_RENEWAL = 'contract_renewal',
  NEW_SUPPLIER_ONBOARDING = 'new_supplier_onboarding',
  DISPUTE_RESOLUTION = 'dispute_resolution',
  SERVICE_LEVEL_AGREEMENT = 'service_level_agreement',
  PAYMENT_TERMS = 'payment_terms',
  DELIVERY_TERMS = 'delivery_terms',
  QUALITY_AGREEMENT = 'quality_agreement',
  WARRANTY_NEGOTIATION = 'warranty_negotiation',
  STRATEGIC_PARTNERSHIP = 'strategic_partnership',
  CUSTOM = 'custom',
}

@Entity('negotiation_templates')
@Index(['organization_id', 'category'])
@Index(['organization_id', 'is_active'])
@Index(['organization_id', 'is_system_template'])
export class NegotiationTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: TemplateCategory,
    default: TemplateCategory.CUSTOM,
  })
  category: TemplateCategory;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_system_template: boolean;

  @Column({ type: 'uuid', nullable: true })
  strategy_id: string;

  @ManyToOne(() => NegotiationStrategy)
  @JoinColumn({ name: 'strategy_id' })
  strategy: NegotiationStrategy;

  @Column({ type: 'simple-json', nullable: true })
  default_context: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  default_objectives: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  ai_configuration: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  negotiation_flow: any[];

  @Column({ type: 'simple-json', nullable: true })
  issue_templates: any[];

  @Column({ type: 'simple-json', nullable: true })
  communication_templates: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  approval_workflow: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  success_criteria: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  usage_count: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  success_rate: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  average_savings: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'uuid', nullable: true })
  parent_template_id: string;

  @ManyToOne(() => NegotiationTemplate)
  @JoinColumn({ name: 'parent_template_id' })
  parent_template: NegotiationTemplate;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}