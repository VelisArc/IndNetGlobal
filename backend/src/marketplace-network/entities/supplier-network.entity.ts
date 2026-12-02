import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';

export enum SupplierNetworkStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  TERMINATED = 'terminated',
}

export enum ConnectionType {
  DIRECT = 'direct',
  VERIFIED = 'verified',
  PREFERRED = 'preferred',
  STRATEGIC = 'strategic',
  EXCLUSIVE = 'exclusive',
}

@Entity('supplier_networks')
@Index(['buyer_organization_id', 'status'])
@Index(['supplier_organization_id', 'status'])
@Index(['connection_type', 'status'])
@Index(['buyer_organization_id', 'supplier_organization_id'], { unique: true })
export class SupplierNetwork {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  buyer_organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'buyer_organization_id' })
  buyerOrganization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  supplier_organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'supplier_organization_id' })
  supplierOrganization: Organization;

  @Column({ type: 'simple-enum', enum: SupplierNetworkStatus, default: SupplierNetworkStatus.PENDING })
  @Index()
  status: SupplierNetworkStatus;

  @Column({ type: 'simple-enum', enum: ConnectionType, default: ConnectionType.DIRECT })
  connection_type: ConnectionType;

  @Column({ type: 'simple-json', nullable: true })
  terms: {
    payment_terms_days?: number;
    currency?: string;
    incoterms?: string;
    minimum_order_value?: number;
    lead_time_days?: number;
    warranty_period_months?: number;
    return_policy?: string;
    discount_structure?: Array<{
      volume_threshold: number;
      discount_percent: number;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  performance: {
    on_time_delivery_rate?: number;
    quality_rating?: number;
    responsiveness_score?: number;
    total_orders?: number;
    total_spend?: number;
    avg_order_value?: number;
    dispute_rate?: number;
    last_evaluation_date?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  categories: Array<{
    category_id: string;
    category_name: string;
    is_primary: boolean;
    approved: boolean;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  approved_products: Array<{
    product_id: string;
    product_name: string;
    approved_at: string;
    approved_by: string;
    custom_price?: number;
    moq?: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  certifications: Array<{
    type: string;
    issuer: string;
    number: string;
    issued_at: string;
    expires_at?: string;
    verified: boolean;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  compliance: {
    esg_score?: number;
    diversity_certified?: boolean;
    iso_certified?: boolean;
    soc2_compliant?: boolean;
    gdpr_compliant?: boolean;
    custom_requirements?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  collaboration: {
    shared_forecasts: boolean;
    joint_planning: boolean;
    vendor_managed_inventory: boolean;
    consignment_inventory: boolean;
    edi_enabled: boolean;
    api_integration: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  risk: {
    financial_risk_score?: number;
    operational_risk_score?: number;
    geographic_risk_score?: number;
    concentration_risk_score?: number;
    overall_risk_level?: 'low' | 'medium' | 'high' | 'critical';
    last_assessment_date?: string;
    mitigation_plan?: string;
  };

  @Column({ type: Date, nullable: true })
  connected_at: Date;

  @Column({ type: Date, nullable: true })
  last_interaction_at: Date;

  @Column({ type: 'uuid', nullable: true })
  invited_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'invited_by' })
  inviter: User;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}