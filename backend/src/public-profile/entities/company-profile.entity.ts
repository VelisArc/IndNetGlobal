import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { CompanyAddress } from './company-address.entity';
import { CompanyContact } from './company-contact.entity';
import { CompanyCertification } from './company-certification.entity';
import { CompanyBankDetail } from './company-bank-detail.entity';
import { CompanyDocument } from './company-document.entity';
import { Review } from './review.entity';
import {
  ProductSpecialization,
  SpecializationCapability,
} from './product-specialization.entity';

export type OrganizationType =
  | 'Buyer'
  | 'Supplier'
  | 'Manufacturer'
  | 'Distributor'
  | 'Exporter'
  | 'Importer'
  | 'ServiceProvider'
  | 'LogisticsPartner'
  | 'WarehouseOperator';
export type OrganizationStatus =
  | 'draft'
  | 'active'
  | 'suspended'
  | 'blocked'
  | 'deactivated';
export type VerificationStatus =
  | 'unverified'
  | 'pending'
  | 'verified'
  | 'rejected'
  | 'expired'
  | 'under_review';
export type RevenueRange =
  | '<1_cr'
  | '1-10_cr'
  | '10-50_cr'
  | '50-100_cr'
  | '100_cr_plus';
export type EmployeeCountRange =
  | '<50'
  | '50-200'
  | '200-500'
  | '500-1000'
  | '1000_plus';
export type DeliveryCapability = 'domestic' | 'international' | 'both';

@Entity('company_profiles')
@Index(['org_id'], { unique: true })
export class CompanyProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  org_id: string;

  @Column({ length: 300 })
  company_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  company_type: OrganizationType;

  @Column({ nullable: true, length: 50 })
  registration_number: string;

  @Column({ nullable: true, length: 50 })
  cin_number: string;

  @Column({ nullable: true, length: 50 })
  pan_number: string;

  @Column({ nullable: true, length: 50 })
  gst_number: string;

  @Column({ nullable: true, length: 50 })
  iec_code: string;

  @Column({ nullable: true, length: 50 })
  msme_number: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ nullable: true })
  founded_year: number;

  @Column({ type: 'varchar', nullable: true, length: 50 })
  employee_count_range: EmployeeCountRange;

  @Column({ type: 'varchar', nullable: true, length: 50 })
  revenue_range: RevenueRange;

  @Column({ nullable: true, length: 500 })
  website: string;

  /** Business contact details shown to buyers and partners. */
  @Column({ nullable: true, length: 255 })
  email: string;

  @Column({ nullable: true, length: 30 })
  phone: string;

  /** Country where the business is registered (ISO country name). */
  @Column({ nullable: true, length: 100 })
  country: string;

  /**
   * The seller's own collection details for direct online settlement. The
   * platform never touches product payments; buyers pay the business directly
   * and the seller confirms receipt on the order. Razorpay remains in use for
   * subscription billing only;
   */
  @Column({ nullable: true, length: 120 })
  payment_upi_id: string;

  @Column({ nullable: true, length: 500 })
  payment_link: string;

  @Column({ type: 'text', nullable: true })
  payment_notes: string;

  /**
   * Opt-in for the third-party shipping marketplace: companies that provide
   * courier / logistics services appear in sellers' shipping-partner picker;
   */
  @Column({ default: false })
  offers_logistics: boolean;

  @Column({ type: 'simple-json', nullable: true })
  social_links: {
    linkedin?: string;
    facebook?: string;
    twitter?: string;
    instagram?: string;
  };

  @Column({ nullable: true, length: 500 })
  logo_url: string;

  @Column({ nullable: true, length: 500 })
  cover_image_url: string;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  latitude: number;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  longitude: number;

  @Column({ type: 'simple-json', nullable: true })
  associated_companies: {
    id: string;
    name: string;
    location_name: string;
    latitude: number | null;
    longitude: number | null;
  }[];

  @Column({ type: 'text', nullable: true })
  business_description: string;

  @Column({ type: 'simple-json', nullable: true })
  key_products: string[];

  @Column({ type: 'simple-json', nullable: true })
  infrastructure_details: {
    factory_count?: number;
    warehouse_count?: number;
    total_area_sqft?: number;
    r_and_d_facility?: boolean;
    quality_control_lab?: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  moq_capability: {
    min_moq: number;
    max_moq: number;
    moq_unit: string;
  };

  @Column({ nullable: true, length: 200 })
  establishment_nature: string;

  @Column({ nullable: true, length: 300 })
  legal_entity_name: string;

  @Column({ type: 'varchar', length: 50, default: 'draft' })
  status: OrganizationStatus;

  @Column({ type: 'varchar', length: 50, default: 'unverified' })
  verification_status: VerificationStatus;

  @Column('decimal', { precision: 3, scale: 2, default: 0 })
  trust_score: number;

  @Column({ default: false })
  is_premium: boolean;

  @Column({ type: 'simple-json', nullable: true })
  preferences: {
    preferred_categories: string[];
    trading_interests: string[];
    notification_preferences: Record<string, boolean>;
  };

  @Column({ default: true })
  is_active: boolean;

  @OneToMany(() => CompanyAddress, (addr) => addr.company, { cascade: true })
  addresses: CompanyAddress[];

  @OneToMany(() => CompanyContact, (contact) => contact.company, {
    cascade: true,
  })
  contacts: CompanyContact[];

  @OneToMany(() => CompanyCertification, (cert) => cert.company, {
    cascade: true,
  })
  certifications: CompanyCertification[];

  @OneToMany(() => CompanyBankDetail, (bank) => bank.company, { cascade: true })
  bank_details: CompanyBankDetail[];

  @OneToMany(() => CompanyDocument, (doc) => doc.company, { cascade: true })
  documents: CompanyDocument[];

  @OneToMany(() => Review, (review) => review.company)
  reviews: Review[];

  @OneToMany(() => ProductSpecialization, (spec) => spec.company)
  product_specializations: ProductSpecialization[];

  @OneToMany(() => SpecializationCapability, (cap) => cap.company)
  capabilities: SpecializationCapability[];

  @Column({ default: false })
  is_verified: boolean;

  @Column('decimal', { precision: 3, scale: 2, default: 0 })
  rating: number;

  @Column({ default: 0 })
  total_reviews: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'org_id' })
  organization: Organization;
}

