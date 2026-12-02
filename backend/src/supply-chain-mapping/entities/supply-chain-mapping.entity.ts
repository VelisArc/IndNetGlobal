import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum SupplyChainNodeType {
  BUYER = 'buyer',
  SUPPLIER_TIER1 = 'supplier_tier1',
  SUPPLIER_TIER2 = 'supplier_tier2',
  SUPPLIER_TIER3 = 'supplier_tier3',
  SUPPLIER_TIER_N = 'supplier_tier_n',
  MANUFACTURER = 'manufacturer',
  DISTRIBUTOR = 'distributor',
  LOGISTICS_PROVIDER = 'logistics_provider',
  RAW_MATERIAL_SOURCE = 'raw_material_source',
}

export enum NodeRiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
  UNKNOWN = 'unknown',
}

export enum RelationshipType {
  DIRECT_SUPPLIER = 'direct_supplier',
  SUB_SUPPLIER = 'sub_supplier',
  RAW_MATERIAL_PROVIDER = 'raw_material_provider',
  LOGISTICS_CARRIER = 'logistics_carrier',
  CONTRACT_MANUFACTURER = 'contract_manufacturer',
}

export enum MappingStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

@Entity('supply_chain_nodes')
@Index(['organization_id', 'node_type', 'tier_level'])
@Index(['organization_id', 'parent_node_id'])
@Index(['organization_id', 'risk_level'])
@Index(['organization_id', 'status'])
export class SupplyChainNode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 150 })
  node_name: string;

  @Column({ type: 'simple-enum', enum: SupplyChainNodeType })
  node_type: SupplyChainNodeType;

  @Column({ type: 'int', default: 1 })
  tier_level: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  legal_entity_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  tax_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  registration_number: string;

  @Column({ type: 'simple-json', nullable: true })
  address: Record<string, any>;

  @Column({ type: 'varchar', length: 100, nullable: true })
  country_code: string;

  @Column({ type: 'varchar', length: 10, nullable: true })
  state_code: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  city: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  contact_person: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  contact_email: string;

  @Column({ type: 'varchar', length: 30, nullable: true })
  contact_phone: string;

  @Column({ type: 'simple-json', nullable: true })
  categories_supplied: string[];

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  annual_spend_usd: number;

  @Column({ type: 'simple-enum', enum: NodeRiskLevel, default: NodeRiskLevel.UNKNOWN })
  risk_level: NodeRiskLevel;

  @Column({ type: 'int', default: 0 })
  risk_score: number;

  @Column({ type: 'simple-json', nullable: true })
  risk_factors: Record<string, any>;

  @Column({ type: 'simple-enum', enum: MappingStatus, default: MappingStatus.DRAFT })
  status: MappingStatus;

  @Column({ type: 'uuid', nullable: true })
  parent_node_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('supply_chain_relationships')
@Index(['organization_id', 'parent_node_id'])
@Index(['organization_id', 'child_node_id'])
@Index(['organization_id', 'relationship_type'])
export class SupplyChainRelationship {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  parent_node_id: string;

  @Column({ type: 'uuid' })
  child_node_id: string;

  @Column({ type: 'simple-enum', enum: RelationshipType })
  relationship_type: RelationshipType;

  @Column({ type: 'varchar', length: 100, nullable: true })
  contract_id: string;

  @Column({ type: Date, nullable: true })
  contract_start_date: Date;

  @Column({ type: Date, nullable: true })
  contract_end_date: Date;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  contracted_value_usd: number;

  @Column({ type: 'int', nullable: true })
  lead_time_days: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  moq: string;

  @Column({ type: 'simple-json', nullable: true })
  payment_terms: Record<string, any>;

  @Column({ type: 'simple-enum', enum: MappingStatus, default: MappingStatus.ACTIVE })
  status: MappingStatus;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('supply_chain_risk_assessments')
@Index(['organization_id', 'node_id', 'assessment_date'])
@Index(['organization_id', 'risk_level'])
export class SupplyChainRiskAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  node_id: string;

  @Column({ type: 'simple-enum', enum: NodeRiskLevel })
  risk_level: NodeRiskLevel;

  @Column({ type: 'int' })
  risk_score: number;

  @Column('simple-json', { nullable: true })
  risk_factors: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  assessment_notes: string;

  @Column({ type: 'uuid', nullable: true })
  assessed_by: string;

  @Column({ type: Date })
  assessment_date: Date;

  @Column({ type: Date, nullable: true })
  next_assessment_due: Date;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}
