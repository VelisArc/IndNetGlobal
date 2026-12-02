import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export type SupplierRecordStatus =
  | 'active'
  | 'inactive'
  | 'pending_approval'
  | 'suspended'
  | 'terminated';

export interface SupplierAddress {
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

export interface SupplierKeyContact {
  userId?: string;
  name?: string;
  email?: string;
  phone?: string;
  role?: string;
  isPrimary?: boolean;
}

/**
 * Canonical supplier master record shared by procurement, spend intelligence,
 * supplier collaboration, contract intelligence and predictive risk modules.
 *
 * The lifecycle module keeps its own process tables (`supplier_lifecycles`,
 * qualifications, performance, ...); this entity is the identity record those
 * processes point at.
 */
@Entity('suppliers')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'name'])
@Index(['supplierCode'], { unique: true, where: 'supplier_code IS NOT NULL' })
export class Supplier {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId: string;

  @ManyToOne(() => Organization, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization?: Organization;

  @Column({ name: 'supplier_code', length: 60, nullable: true })
  supplierCode?: string;

  @Column({ length: 300 })
  name: string;

  @Column({ name: 'legal_name', length: 300, nullable: true })
  legalName?: string;

  @Column({ length: 30, default: 'active' })
  status: SupplierRecordStatus;

  @Column({ length: 50, nullable: true })
  tier?: string;

  @Column({ length: 120, nullable: true })
  category?: string;

  @Column({ length: 200, nullable: true })
  email?: string;

  @Column({ length: 50, nullable: true })
  phone?: string;

  @Column({ length: 300, nullable: true })
  website?: string;

  @Column({ type: 'simple-json', nullable: true })
  address?: SupplierAddress;

  @Column({ name: 'key_contacts', type: 'simple-json', nullable: true })
  keyContacts?: SupplierKeyContact[];

  @Column({ name: 'payment_terms', length: 100, nullable: true })
  paymentTerms?: string;

  @Column({ length: 3, default: 'USD' })
  currency: string;

  @Column({ name: 'tax_id', length: 80, nullable: true })
  taxId?: string;

  @Column({ name: 'risk_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  riskScore: number;

  @Column({ name: 'performance_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  performanceScore: number;

  @Column({ name: 'quality_rating', type: 'decimal', precision: 5, scale: 2, default: 0 })
  qualityRating: number;

  @Column({ name: 'on_time_delivery_rate', type: 'decimal', precision: 5, scale: 2, default: 0 })
  onTimeDeliveryRate: number;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
