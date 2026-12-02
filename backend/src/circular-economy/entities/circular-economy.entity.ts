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

export enum CircularProductStatus {
  ACTIVE = 'active',
  IN_USE = 'in_use',
  COLLECTED = 'collected',
  REFURBISHING = 'refurbishing',
  REFURBISHED = 'refurbished',
  RECYCLING = 'recycling',
  RECYCLED = 'recycled',
  DISPOSED = 'disposed',
  ARCHIVED = 'archived',
}

export enum MaterialType {
  METAL_FERROUS = 'metal_ferrous',
  METAL_NON_FERROUS = 'metal_non_ferrous',
  PLASTIC = 'plastic',
  GLASS = 'glass',
  PAPER_CARDBOARD = 'paper_cardboard',
  TEXTILE = 'textile',
  ELECTRONICS = 'electronics',
  BATTERY = 'battery',
  CHEMICAL = 'chemical',
  COMPOSITE = 'composite',
  ORGANIC = 'organic',
  HAZARDOUS = 'hazardous',
  OTHER = 'other',
}

export enum LifecycleStage {
  RAW_MATERIAL = 'raw_material',
  MANUFACTURING = 'manufacturing',
  DISTRIBUTION = 'distribution',
  USE = 'use',
  COLLECTION = 'collection',
  SORTING = 'sorting',
  REFURBISHMENT = 'refurbishment',
  RECYCLING = 'recycling',
  ENERGY_RECOVERY = 'energy_recovery',
  DISPOSAL = 'disposal',
}

export enum CircularityStrategy {
  REDUCE = 'reduce',
  REUSE = 'reuse',
  REPAIR = 'repair',
  REFURBISH = 'refurbish',
  REMANUFACTURE = 'remanufacture',
  REPURPOSE = 'repurpose',
  RECYCLE = 'recycle',
  RECOVER = 'recover',
  REGENERATE = 'regenerate',
}

export enum CarbonCreditStatus {
  PENDING = 'pending',
  VERIFIED = 'verified',
  ISSUED = 'issued',
  RETIRED = 'retired',
  EXPIRED = 'expired',
  REJECTED = 'rejected',
}

export enum DPPStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  UPDATED = 'updated',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
}

@Entity('dpp_digital_product_passports')
@Index(['organization_id', 'product_id'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['dpp_id'], { unique: true })
export class DigitalProductPassport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ length: 100, unique: true })
  dpp_id: string;

  @Column({ length: 100 })
  version: string;

  @Column({
    type: 'simple-enum',
    enum: DPPStatus,
    default: DPPStatus.DRAFT,
  })
  status: DPPStatus;

  // Product Identification
  @Column({ type: 'simple-json' })
  product_identification: {
    gtin?: string;
    serial_number?: string;
    batch_lot_number?: string;
    manufacturing_date: Date;
    manufacturing_location: {
      facility_name: string;
      address: string;
      country: string;
      coordinates?: { lat: number; lng: number };
    };
    manufacturer: {
      name: string;
      legal_entity_id: string;
      contact: Record<string, any>;
    };
  };

  // Material Composition
  @Column({ type: 'simple-json' })
  material_composition: Array<{
    material_id: string;
    material_type: MaterialType;
    material_name: string;
    chemical_formula?: string;
    cas_number?: string;
    weight_grams: number;
    weight_percentage: number;
    recycled_content_percentage: number;
    bio_based_content_percentage: number;
    hazard_classification?: string;
    restricted_substances?: Array<{
      substance: string;
      concentration_ppm: number;
      regulation: string;
    }>;
    source: {
      supplier_id?: string;
      supplier_name?: string;
      country_of_origin: string;
      certification?: string[];
    };
  }>;

  // Bill of Materials for Circularity
  @Column({ type: 'simple-json', nullable: true })
  circular_bom: Array<{
    component_id: string;
    component_name: string;
    quantity: number;
    unit: string;
    material_composition_ref: string[];
    disassembly_instructions?: string;
    separation_difficulty: 'easy' | 'moderate' | 'difficult' | 'impossible';
    circularity_potential: {
      reusable: boolean;
      refurbishable: boolean;
      recyclable: boolean;
      recoverable: boolean;
    };
    estimated_recovery_value?: number;
  }>;

  // Carbon Footprint
  @Column({ type: 'simple-json' })
  carbon_footprint: {
    total_kg_co2e: number;
    scope_1_kg_co2e: number;
    scope_2_kg_co2e: number;
    scope_3_kg_co2e: number;
    breakdown_by_stage: Record<LifecycleStage, number>;
    breakdown_by_material: Record<string, number>;
    methodology: string;
    calculation_date: Date;
    verified_by?: string;
    verification_standard?: string;
    expiry_date?: Date;
  };

  // Circularity Metrics
  @Column({ type: 'simple-json' })
  circularity_metrics: {
    material_circularity_indicator: number; // 0-1 (Ellen MacArthur Foundation)
    recycled_content_rate: number;
    recyclability_rate: number;
    reusability_score: number;
    repairability_score: number;
    durability_years: number;
    modularity_score: number;
    upgradeability_score: number;
    disassembly_time_minutes: number;
    critical_materials_count: number;
  };

  // Use Phase Tracking
  @Column({ type: 'simple-json', nullable: true })
  use_phase_tracking: {
    current_owner?: {
      type: 'business' | 'consumer';
      organization_id?: string;
      user_id?: string;
      acquired_at: Date;
    };
    usage_data?: {
      operating_hours?: number;
      cycles_completed?: number;
      condition_score?: number; // 0-100
      maintenance_events?: Array<{
        date: Date;
        type: 'preventive' | 'corrective' | 'upgrade';
        description: string;
        parts_replaced: string[];
        cost?: number;
      }>;
      performance_metrics?: Record<string, any>;
    };
    predicted_remaining_life?: {
      years: number;
      confidence: number;
      method: string;
    };
  };

  // End-of-Life Options
  @Column({ type: 'simple-json' })
  end_of_life_options: Array<{
    strategy: CircularityStrategy;
    description: string;
    estimated_recovery_value: number;
    estimated_carbon_savings_kg_co2e: number;
    required_processing: string[];
    partner_facilities?: Array<{
      facility_id: string;
      facility_name: string;
      location: string;
      certifications: string[];
      capacity_tons_per_year: number;
    }>;
    regulatory_requirements?: string[];
    economics: {
      collection_cost: number;
      processing_cost: number;
      revenue_potential: number;
      net_value: number;
    };
    feasibility_score: number; // 0-100
  }>;

  // Regulatory Compliance
  @Column({ type: 'simple-json', nullable: true })
  regulatory_compliance: Array<{
    regulation: string; // e.g., 'EU ESPR', 'EU Battery Regulation', 'WEEE', 'RoHS', 'REACH'
    jurisdiction: string;
    status: 'compliant' | 'non_compliant' | 'pending' | 'exempt';
    evidence?: string[];
    expiry_date?: Date;
    responsible_party?: string;
  }>;

  // Certifications & Standards
  @Column({ type: 'simple-json', nullable: true })
  certifications: Array<{
    standard: string; // e.g., 'ISO 14021', 'ISO 14067', 'Cradle to Cradle', 'EPEAT'
    issuer: string;
    certificate_number: string;
    issued_at: Date;
    expires_at: Date;
    scope: string;
    level?: string;
  }>;

  // Data Access & Sharing
  @Column({ type: 'simple-json' })
  data_access: {
    public_fields: string[];
    restricted_fields: string[];
    access_policies: Array<{
      role: string;
      fields: string[];
      conditions?: string;
    }>;
    api_endpoint?: string;
    blockchain_anchor?: {
      network: string;
      transaction_hash: string;
      block_number: number;
    };
  };

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ nullable: true })
  published_at: Date;

  @Column({ nullable: true })
  expires_at: Date;
}

@Entity('material_passports')
@Index(['organization_id', 'material_id'], { unique: true })
@Index(['organization_id', 'material_type'])
@Index(['cas_number'])
export class MaterialPassport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100, unique: true })
  material_id: string;

  @Column({ length: 100 })
  version: string;

  @Column({ type: 'simple-enum', enum: MaterialType })
  material_type: MaterialType;

  @Column({ length: 200 })
  material_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100, nullable: true })
  chemical_formula: string;

  @Column({ length: 50, nullable: true })
  cas_number: string;

  @Column({ length: 50, nullable: true })
  ec_number: string;

  @Column({ type: 'simple-json' })
  composition: Array<{
    element_compound: string;
    percentage: number;
    role: 'base' | 'alloying' | 'impurity' | 'additive' | 'coating';
  }>;

  @Column({ type: 'simple-json' })
  physical_properties: {
    density_kg_m3?: number;
    melting_point_c?: number;
    boiling_point_c?: number;
    tensile_strength_mpa?: number;
    yield_strength_mpa?: number;
    elongation_percentage?: number;
    hardness?: { value: number; scale: string };
    thermal_conductivity?: number;
    electrical_conductivity?: number;
  };

  @Column({ type: 'simple-json' })
  sourcing: {
    primary_sources: Array<{
      supplier_id: string;
      supplier_name: string;
      country: string;
      mine_site?: string;
      certification?: string[];
      esg_rating?: string;
    }>;
    recycled_content_sources?: Array<{
      source_type: 'post_industrial' | 'post_consumer';
      collection_system: string;
      processing_facility: string;
      percentage: number;
    }>;
    conflict_mineral_status?: 'drc_conflict_free' | 'not_drc_conflict_free' | 'unknown';
    responsible_sourcing_standard?: string;
  };

  @Column({ type: 'simple-json' })
  environmental_impact: {
    carbon_footprint_kg_co2e_per_kg: number;
    water_footprint_l_per_kg: number;
    energy_consumption_mj_per_kg: number;
    land_use_m2_per_kg: number;
    toxicity_score?: number;
    ecotoxicity_score?: number;
    methodology: string;
    data_quality: 'primary' | 'secondary' | 'proxy';
  };

  @Column({ type: 'simple-json' })
  circularity_potential: {
    recyclability_rate: number;
    recycling_processes: Array<{
      process: string;
      technology_readiness_level: number;
      yield_percentage: number;
      energy_requirement_mj_per_kg: number;
      output_quality: 'same_grade' | 'lower_grade' | 'mixed';
      facilities_count: number;
    }>;
    substitutability: {
      alternative_materials: string[];
      substitution_difficulty: 'easy' | 'moderate' | 'difficult';
      performance_impact: string;
    };
    criticality: {
      is_critical_raw_material: boolean;
      supply_risk_score: number;
      economic_importance_score: number;
    };
  };

  @Column({ type: 'simple-json', nullable: true })
  regulatory: {
    reach_registration?: string;
    sds_available: boolean;
    sds_version?: string;
    hazard_classifications?: string[];
    transport_classification?: string;
    waste_codes?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  market_data: {
    current_price_usd_per_kg?: number;
    price_volatility_12m?: number;
    supply_demand_balance?: 'surplus' | 'balanced' | 'deficit';
    major_producers?: string[];
    major_consumers?: string[];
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

@Entity('circular_product_instances')
@Index(['organization_id', 'dpp_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'current_owner_id'])
@Index(['serial_number'])
export class CircularProductInstance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  dpp_id: string;

  @ManyToOne(() => DigitalProductPassport)
  @JoinColumn({ name: 'dpp_id' })
  dpp: DigitalProductPassport;

  @Column({ length: 100 })
  serial_number: string;

  @Column({ length: 100, nullable: true })
  batch_lot_number: string;

  @Column({
    type: 'simple-enum',
    enum: CircularProductStatus,
    default: CircularProductStatus.ACTIVE,
  })
  status: CircularProductStatus;

  @Column({ type: 'uuid', nullable: true })
  current_owner_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'current_owner_id' })
  current_owner: Organization;

  @Column({ type: 'simple-json', nullable: true })
  current_custodian: {
    type: 'manufacturer' | 'distributor' | 'retailer' | 'business_user' | 'consumer' | 'collection_scheme' | 'refurbisher' | 'recycler';
    entity_id: string;
    entity_name: string;
    location: string;
    since: Date;
  };

  @Column({ type: 'simple-json' })
  lifecycle_events: Array<{
    event_id: string;
    stage: LifecycleStage;
    strategy?: CircularityStrategy;
    timestamp: Date;
    location: string;
    actor: {
      type: string;
      entity_id: string;
      entity_name: string;
    };
    description: string;
    input_condition?: number; // 0-100
    output_condition?: number; // 0-100
    components_recovered?: string[];
    materials_recovered_kg?: number;
    carbon_impact_kg_co2e?: number;
    cost_revenue?: number;
    documentation?: string[];
    verified_by?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  current_condition: {
    overall_score: number; // 0-100
    cosmetic_score: number;
    functional_score: number;
    battery_health?: number;
    last_inspection: Date;
    inspector_id?: string;
    issues: Array<{
      component: string;
      issue: string;
      severity: 'minor' | 'major' | 'critical';
      repairable: boolean;
      estimated_repair_cost?: number;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  ownership_history: Array<{
    owner_id: string;
    owner_name: string;
    owner_type: string;
    acquired_at: Date;
    transferred_at?: Date;
    transfer_type: 'sale' | 'lease' | 'return' | 'donation' | 'warranty' | 'end_of_lease';
    contract_reference?: string;
    value_at_transfer?: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  service_history: Array<{
    service_id: string;
    date: Date;
    type: 'maintenance' | 'repair' | 'upgrade' | 'inspection' | 'cleaning' | 'calibration';
    provider_id: string;
    provider_name: string;
    description: string;
    parts_used: Array<{ part_number: string; quantity: number; condition: 'new' | 'refurbished' }>;
    labor_hours: number;
    cost: number;
    warranty_claim: boolean;
    outcome: 'success' | 'partial' | 'failed';
    next_service_due?: Date;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  predicted_end_of_life: {
    estimated_date: Date;
    confidence: number;
    method: string;
    key_factors: string[];
    recommended_action: CircularityStrategy;
    estimated_recovery_value: number;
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

@Entity('lca_life_cycle_assessments')
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'status'])
@Index(['standard'])
export class LifeCycleAssessment {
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

  @Column({ length: 200 })
  name: string;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  standard: string; // ISO 14040/14044, ISO 14067, GHG Protocol, PEF, EPD

  @Column({ type: 'simple-enum', enum: ['cradle_to_gate', 'cradle_to_grave', 'cradle_to_cradle', 'gate_to_gate', 'well_to_wheel'] })
  scope: 'cradle_to_gate' | 'cradle_to_grave' | 'cradle_to_cradle' | 'gate_to_gate' | 'well_to_wheel';

  @Column({ type: 'simple-json' })
  functional_unit: {
    description: string;
    quantity: number;
    unit: string;
    reference_flow: string;
  };

  @Column({ type: 'simple-json' })
  system_boundaries: {
    included_stages: LifecycleStage[];
    excluded_stages: LifecycleStage[];
    cut_off_criteria: string;
    allocation_method: 'physical' | 'economic' | 'mass' | 'energy' | 'system_expansion';
    geographic_scope: string[];
    temporal_scope: { start: Date; end: Date };
    technological_scope: string;
  };

  @Column({ type: 'simple-json' })
  inventory_analysis: {
    inputs: Array<{
      flow_name: string;
      category: 'material' | 'energy' | 'water' | 'land';
      amount: number;
      unit: string;
      source: 'primary' | 'secondary' | 'calculated' | 'estimated';
      data_quality: number; // 1-5
      location?: string;
    }>;
    outputs: Array<{
      flow_name: string;
      category: 'product' | 'emission_air' | 'emission_water' | 'emission_soil' | 'waste' | 'co_product';
      amount: number;
      unit: string;
      destination?: string;
      treatment?: string;
    }>;
  };

  @Column({ type: 'simple-json' })
  impact_assessment: {
    method: string; // ReCiPe, EF 3.0, IPCC, TRACI, etc;
    version: string;
    results: Record<string, {
      value: number;
      unit: string;
      characterization_factor?: number;
    }>;
    key_impact_categories: {
      climate_change_kg_co2e: number;
      ozone_depletion_kg_cfc11e?: number;
      acidification_mol_h_plus_e?: number;
      eutrophication_freshwater_kg_p_e?: number;
      eutrophication_marine_kg_n_e?: number;
      eutrophication_terrestrial_mol_n_e?: number;
      photochemical_ozone_formation_kg_nmvoc_e?: number;
      resource_use_minerals_kg_sb_e?: number;
      resource_use_fossil_mj?: number;
      water_use_m3_deprived?: number;
      land_use_pt?: number;
      toxicity_cancer_ctu_h?: number;
      toxicity_non_cancer_ctu_h?: number;
      ecotoxicity_freshwater_ctu_e?: number;
      ionizing_radiation_k_bq_u235_e?: number;
      particulate_matter_disease_incidence?: number;
    };
  };

  @Column({ type: 'simple-json', nullable: true })
  interpretation: {
    hotspots: Array<{
      process: string;
      impact_category: string;
      contribution_percentage: number;
      recommendation: string;
    }>;
    sensitivity_analysis?: Record<string, any>;
    uncertainty_analysis?: Record<string, any>;
    scenario_analysis?: Array<{
      name: string;
      description: string;
      results: Record<string, number>;
    }>;
    improvement_potential: Array<{
      measure: string;
      impact_reduction: Record<string, number>;
      cost_estimate?: number;
      feasibility: 'high' | 'medium' | 'low';
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  verification: {
    verified: boolean;
    verifier?: string;
    verification_date?: Date;
    verification_standard?: string;
    certificate_number?: string;
    scope_of_verification?: string;
    statements?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  epd_registration: {
    program_operator: string;
    registration_number: string;
    published_date: Date;
    valid_until: Date;
    pcr_reference: string;
  };

  @Column({ type: 'varchar', default: 'draft' })
  status: 'draft' | 'in_progress' | 'completed' | 'verified' | 'published' | 'expired';

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ nullable: true })
  completed_at: Date;
}

@Entity('carbon_credits')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'project_id'])
@Index(['registry', 'serial_number'], { unique: true })
@Index(['vintage'])
export class CarbonCredit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  project_id: string;

  @Column({ length: 200 })
  project_name: string;

  @Column({ type: 'text', nullable: true })
  project_description: string;

  @Column({ length: 50 })
  registry: string; // Verra, Gold Standard, CDM, ART, Climate Action Reserve, etc;
  @Column({ length: 100, unique: true })
  serial_number: string;

  @Column({ type: 'int' })
  vintage: number; // Year of emission reduction

  @Column({ type: 'decimal', precision: 15, scale: 3 })
  quantity_tons_co2e: number;

  @Column({ type: 'decimal', precision: 15, scale: 3, default: 0 })
  quantity_retired_tons_co2e: number;

  @Column({
    type: 'simple-enum',
    enum: CarbonCreditStatus,
    default: CarbonCreditStatus.PENDING,
  })
  status: CarbonCreditStatus;

  @Column({ type: 'simple-json' })
  project_details: {
    project_type: 'renewable_energy' | 'energy_efficiency' | 'forestry' | 'agriculture' | 'waste_management' | 'industrial' | 'transport' | 'blue_carbon' | 'carbon_removal' | 'avoidance';
    methodology: string;
    country: string;
    region?: string;
    coordinates?: { lat: number; lng: number };
    developer: string;
    validator?: string;
    registration_date: Date;
    crediting_period: { start: Date; end: Date };
    sdg_contributions?: number[];
    co_benefits?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  purchase_details: {
    purchased_from: string;
    purchase_date: Date;
    price_usd_per_ton?: number;
    total_cost_usd?: number;
    contract_reference?: string;
    broker?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  retirement_details: {
    retired_at?: Date;
    retired_by?: string;
    retirement_reason?: string;
    beneficiary?: string;
    certificate_url?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  quality_attributes: {
    additionality_score?: number; // 0-100
    permanence_score?: number; // 0-100
    leakage_risk_score?: number; // 0-100
    verification_standard?: string;
    vintage_quality?: 'high' | 'medium' | 'low';
    correspondent_approvals?: string[];
  };

  @Column({ type: 'uuid', nullable: true })
  linked_dpp_id: string;

  @ManyToOne(() => DigitalProductPassport)
  @JoinColumn({ name: 'linked_dpp_id' })
  linked_dpp: DigitalProductPassport;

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

@Entity('circular_supply_chain_nodes')
@Index(['organization_id', 'node_type'])
@Index(['organization_id', 'status'])
export class CircularSupplyChainNode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'simple-enum', enum: ['collection_point', 'sorting_facility', 'refurbishment_center', 'recycling_plant', 'remanufacturing_facility', 'redistribution_hub', 'retail_takeback', 'consumer_drop_off', 'industrial_symbiosis', 'waste_to_energy', 'landfill', 'other'] })
  node_type: string;

  @Column({ type: 'simple-json' })
  location: {
    address: string;
    city: string;
    region: string;
    country: string;
    coordinates: { lat: number; lng: number };
    timezone: string;
  };

  @Column({ type: 'simple-json' })
  capacity: {
    annual_throughput_tons: number;
    accepted_materials: MaterialType[];
    accepted_product_categories: string[];
    processing_lines: Array<{
      name: string;
      technology: string;
      capacity_tons_per_year: number;
      efficiency_percentage: number;
      output_quality_grades: string[];
    }>;
  };

  @Column({ type: 'simple-json' })
  certifications: Array<{
    standard: string;
    issuer: string;
    certificate_number: string;
    valid_from: Date;
    valid_until: Date;
    scope: string;
  }>;

  @Column({ type: 'simple-json' })
  environmental_performance: {
    energy_consumption_mwh_per_year: number;
    renewable_energy_percentage: number;
    water_consumption_m3_per_year: number;
    waste_generated_tons_per_year: number;
    emissions_kg_co2e_per_ton_processed: number;
    recovery_rate_percentage: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  economics: {
    gate_fee_per_ton?: number;
    revenue_per_ton_output?: number;
    operating_cost_per_ton?: number;
    capex_investment_usd?: number;
    payback_period_years?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  partnerships: Array<{
    partner_id: string;
    partner_name: string;
    partnership_type: 'supplier' | 'customer' | 'technology' | 'logistics' | 'financial' | 'research';
    contract_start: Date;
    contract_end?: Date;
    terms_summary: string;
  }>;

  @Column({ type: 'varchar', default: 'active' })
  status: 'active' | 'inactive' | 'maintenance' | 'decommissioned' | 'planned';

  @Column({ type: 'uuid', nullable: true })
  supplier_profile_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_profile_id' })
  supplier_profile: SupplierProfile;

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

@Entity('circular_material_flows')
@Index(['organization_id', 'from_node_id'])
@Index(['organization_id', 'to_node_id'])
@Index(['organization_id', 'material_type'])
@Index(['timestamp'])
export class CircularMaterialFlow {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  from_node_id: string;

  @ManyToOne(() => CircularSupplyChainNode)
  @JoinColumn({ name: 'from_node_id' })
  from_node: CircularSupplyChainNode;

  @Column({ type: 'uuid' })
  to_node_id: string;

  @ManyToOne(() => CircularSupplyChainNode)
  @JoinColumn({ name: 'to_node_id' })
  to_node: CircularSupplyChainNode;

  @Column({ type: 'simple-enum', enum: MaterialType })
  material_type: MaterialType;

  @Column({ length: 100, nullable: true })
  material_grade: string;

  @Column({ type: 'decimal', precision: 15, scale: 3 })
  quantity_tons: number;

  @Column({ type: 'simple-json' })
  quality: {
    purity_percentage: number;
    contamination_percentage: number;
    moisture_content_percentage?: number;
    grade: string;
    test_results?: Record<string, any>;
  };

  @Column({ type: 'simple-json' })
  logistics: {
    transport_mode: 'truck' | 'rail' | 'ship' | 'barge' | 'pipeline' | 'conveyor';
    distance_km: number;
    co2e_kg_per_ton_km: number;
    total_co2e_kg: number;
    cost_usd_per_ton: number;
    carrier?: string;
  };

  @Column()
  timestamp: Date;

  @Column({ type: 'simple-json', nullable: true })
  processing: {
    process_type: string;
    input_quantity_tons: number;
    output_quantity_tons: number;
    yield_percentage: number;
    energy_consumed_mwh: number;
    water_consumed_m3: number;
    emissions_kg_co2e: number;
    by_products?: Array<{ material: string; quantity_tons: number; destination: string }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  traceability: {
    batch_ids: string[];
    dpp_ids?: string[];
    blockchain_anchors?: Array<{ network: string; tx_hash: string }>;
    chain_of_custody_docs?: string[];
  };

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('industrial_symbiosis_exchanges')
@Index(['organization_id', 'status'])
@Index(['provider_node_id'])
@Index(['receiver_node_id'])
export class IndustrialSymbiosisExchange {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  provider_node_id: string;

  @ManyToOne(() => CircularSupplyChainNode)
  @JoinColumn({ name: 'provider_node_id' })
  provider_node: CircularSupplyChainNode;

  @Column({ type: 'uuid' })
  receiver_node_id: string;

  @ManyToOne(() => CircularSupplyChainNode)
  @JoinColumn({ name: 'receiver_node_id' })
  receiver_node: CircularSupplyChainNode;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: MaterialType })
  resource_type: MaterialType;

  @Column({ length: 100, nullable: true })
  resource_name: string;

  @Column({ type: 'decimal', precision: 15, scale: 3 })
  annual_quantity_tons: number;

  @Column({ type: 'simple-json' })
  resource_specifications: {
    quality_requirements: Record<string, any>;
    delivery_schedule: string;
    packaging_requirements?: string;
    handling_requirements?: string;
  };

  @Column({ type: 'simple-json' })
  benefits: {
    provider: {
      cost_savings_usd_per_year: number;
      waste_reduction_tons_per_year: number;
      emission_reduction_kg_co2e_per_year: number;
      revenue_usd_per_year?: number;
    };
    receiver: {
      cost_savings_usd_per_year: number;
      virgin_material_displacement_tons_per_year: number;
      emission_reduction_kg_co2e_per_year: number;
      supply_security_improvement: string;
    };
    system: {
      total_emission_reduction_kg_co2e_per_year: number;
      circularity_improvement_percentage: number;
      transport_km_saved_per_year: number;
    };
  };

  @Column({ type: 'simple-json', nullable: true })
  agreement: {
    contract_start: Date;
    contract_end?: Date;
    pricing_model: 'fixed' | 'variable' | 'cost_plus' | 'market_indexed';
    price_usd_per_ton?: number;
    escalation_clause?: string;
    force_majeure?: string;
    termination_notice_days: number;
    performance_guarantees?: Record<string, any>;
  };

  @Column({ type: 'varchar', default: 'proposed' })
  status: 'proposed' | 'negotiating' | 'active' | 'paused' | 'completed' | 'terminated';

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

@Entity('circular_economy_kpis')
@Index(['organization_id', 'period_start'])
@Index(['organization_id', 'kpi_type'])
export class CircularEconomyKPI {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: [
    'material_circularity_indicator',
    'recycled_input_rate',
    'recycling_rate',
    'reuse_rate',
    'refurbishment_rate',
    'remanufacturing_rate',
    'waste_generation_intensity',
    'waste_diversion_rate',
    'landfill_avoidance_rate',
    'product_lifetime_extension',
    'carbon_footprint_reduction',
    'water_footprint_reduction',
    'energy_footprint_reduction',
    'critical_material_dependency',
    'supply_chain_circularity',
    'revenue_from_circular_activities',
    'cost_savings_from_circular_activities',
    'investment_in_circular_initiatives',
    'jobs_created_circular_economy',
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
    baseline_date?: Date;
    trajectory?: Array<{ date: Date; value: number }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  methodology: {
    calculation_method: string;
    data_sources: string[];
    assumptions: string[];
    limitations: string[];
    confidence_level: number;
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

export const CircularEconomyEntities = [
  DigitalProductPassport,
  MaterialPassport,
  CircularProductInstance,
  LifeCycleAssessment,
  CarbonCredit,
  CircularSupplyChainNode,
  CircularMaterialFlow,
  IndustrialSymbiosisExchange,
  CircularEconomyKPI,
];