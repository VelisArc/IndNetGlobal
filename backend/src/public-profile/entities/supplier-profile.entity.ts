import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('public_supplier_profiles')
@Index(['org_id'], { unique: true })
@Index(['verification_status'])
export class SupplierProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  org_id: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 300, nullable: true })
  company_name: string;

  @Column({ length: 100, nullable: true })
  region: string;

  @Column({ length: 100, nullable: true })
  country: string;

  @Column({ length: 100, nullable: true })
  state: string;

  @Column({ length: 100, nullable: true })
  city: string;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  reliability_score: number;

  @Column({ length: 50, default: 'unverified' })
  verification_status: string;

  @Column('decimal', { precision: 3, scale: 2, default: 0 })
  rating: number;

  @Column({ default: 0 })
  total_reviews: number;

  @Column({ default: 0 })
  response_rate: number;

  @Column({ default: 0 })
  on_time_delivery_rate: number;

  @Column({ default: 0 })
  quality_score: number;

  @Column('decimal', { precision: 3, scale: 2, nullable: true })
  trust_score: number;

  @Column({ default: false })
  is_verified: boolean;

  @Column({ type: 'simple-json', nullable: true })
  verification_details: Record<string, any>;

  @Column({ nullable: true, type: Date })
  verification_expires_at: string;

  @Column({ type: 'simple-json', nullable: true })
  capabilities: {
    manufacturing: boolean;
    oem: boolean;
    odm: boolean;
    trading: boolean;
    custom: boolean;
  };

  @Column({ nullable: true, type: 'simple-json' })
  main_products: string[];

  @Column({ type: 'simple-json', nullable: true })
  certifications: {
    name: string;
    number: string;
    expiry_date: string;
    verified: boolean;
  }[];

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  average_unit_cost: number;

  @Column({ nullable: true })
  average_lead_time_days: number;

  @Column({ default: 0 })
  total_fulfilled_orders: number;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  fulfillment_rate: number;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  response_time_hours: number;

  @Column({ default: 0 })
  total_rfqs_received: number;

  @Column({ default: 0 })
  total_quotes_submitted: number;

  @Column({ default: 0 })
  win_count: number;

  @Column({ type: 'simple-json', nullable: true })
  payment_methods: string[];

  @Column({ type: 'simple-json', nullable: true })
  shipping_methods: string[];

  @Column({ type: 'simple-json', nullable: true })
  social_links: Record<string, string>;

  @Column({ type: 'text', nullable: true })
  company_website: string;

  @Column({ type: 'simple-json', nullable: true })
  business_hours: Record<string, string>;

  @Column({ type: 'simple-json', nullable: true })
  languages_spoken: string[];

  @Column({ default: false })
  is_premium: boolean;

  @Column({ default: false })
  is_blacklisted: boolean;

  @Column({ type: 'text', nullable: true })
  blacklist_reason: string;

  @Column({ type: 'simple-json', nullable: true })
  trade_references: Array<{
    company: string;
    contact: string;
    relationship: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  export_markets: string[];

  @Column({ default: 0 })
  years_in_business: number;

  @Column({ nullable: true })
  annual_revenue: number;

  @Column({ nullable: true })
  employee_count: number;

  @Column({ type: 'simple-json', nullable: true })
  factory_info: {
    total_area_sqft: number;
    production_lines: number;
    monthly_capacity: string;
    oem_service: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  quality_control: {
    inhouse_qc: boolean;
    third_party_qc: boolean;
    inspection_type: string;
    defect_rate: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  badges: Array<{ code: string; label: string; awarded_at: string }>;

  // ---------------------------------------------------------------------------
  // Supplier intelligence attributes
  //
  // The supplier recommendation and risk engines score a candidate on
  // maturity, innovation, sustainability, financial health and concentration
  // risk. Without these columns the engines had to guess from free-text
  // description, which produced unstable rankings. They are nullable and
  // optional: a supplier that has not disclosed a value is scored neutrally
  // rather than being penalised for a missing record.
  // ---------------------------------------------------------------------------

  /** Year the company was established. Used for the maturity score. */
  @Column({ nullable: true })
  founded_year: number;

  /**
   * Organisation that owns the profile. `org_id` is the tenant key for
   * supplier profiles; this alias keeps tenant scoping explicit for the
   * engines that read the profile as an organisation record.
   */
  @Column({ nullable: true })
  organization_id: string;

  /** Credit rating assigned by an agency (A–D). */
  @Column({ length: 10, nullable: true })
  credit_rating: string;

  /** Net profit as a percentage of revenue. */
  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  profit_margin: number;

  /** Total debt divided by total equity. */
  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  debt_to_equity: number;

  /** Annual research and development expenditure. */
  @Column({ type: 'decimal', precision: 14, scale: 2, nullable: true })
  r_and_d_spend: number;

  /** Number of active patents held by the supplier. */
  @Column({ nullable: true })
  patent_count: number;

  /** Number of new products introduced in the last reporting period. */
  @Column({ nullable: true })
  new_product_count: number;

  /** ESG-specific certifications (ISO 14001, GRI, SBTi, ...). */
  @Column({ type: 'simple-json', nullable: true })
  esg_certifications: string[];

  /** True when the supplier has a verified carbon-neutral claim. */
  @Column({ default: false })
  carbon_neutral: boolean;

  /** Share of energy consumption from renewable sources, as a percentage. */
  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  renewable_energy_pct: number;

  /** True when production depends on a single manufacturing site. */
  @Column({ default: false })
  single_site: boolean;

  /** True when the supplier operates in a jurisdiction on the risk register. */
  @Column({ default: false })
  high_risk_country: boolean;

  /** True when delivery depends on a single key individual. */
  @Column({ default: false })
  key_person_dependency: boolean;

  /** Catalogue categories the supplier can serve. */
  @Column({ type: 'simple-json', nullable: true })
  categories: string[];

  /** True when the supplier is a preferred/approved partner for the buyer. */
  @Column({ default: false })
  is_preferred: boolean;

  /** Customer references offered as evidence of trading history. */
  @Column({ type: 'simple-json', nullable: true })
  customer_references: Array<{
    company: string;
    relationship: string;
    years: number;
  }>;

  /** Declared carbon footprint (kg CO2e) per unit of output. */
  @Column({ type: 'decimal', precision: 12, scale: 4, nullable: true })
  carbon_footprint: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
