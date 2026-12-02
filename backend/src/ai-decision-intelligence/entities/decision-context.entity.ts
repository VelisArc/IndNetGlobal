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
import { DecisionModel } from './decision-model.entity';

export enum DecisionContextType {
  PROCUREMENT_REQUEST = 'procurement_request',
  PURCHASE_ORDER = 'purchase_order',
  REQUISITION = 'requisition',
  SUPPLIER_EVALUATION = 'supplier_evaluation',
  CONTRACT_REVIEW = 'contract_review',
  INVENTORY_REPLENISHMENT = 'inventory_replenishment',
  DEMAND_FORECAST = 'demand_forecast',
  PRICE_NEGOTIATION = 'price_negotiation',
  CASH_FLOW_PLANNING = 'cash_flow_planning',
  RISK_ASSESSMENT = 'risk_assessment',
  LOGISTICS_PLANNING = 'logistics_planning',
  PRODUCTION_SCHEDULING = 'production_scheduling',
  WORKFORCE_PLANNING = 'workforce_planning',
  SUSTAINABILITY_REPORTING = 'sustainability_reporting',
  CUSTOM = 'custom',
}

export enum DecisionContextStatus {
  PENDING = 'pending',
  ANALYZING = 'analyzing',
  RECOMMENDATION_READY = 'recommendation_ready',
  DECISION_MADE = 'decision_made',
  IMPLEMENTED = 'implemented',
  CLOSED = 'closed',
  CANCELLED = 'cancelled',
}

export enum DecisionUrgency {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export interface DecisionContextData {
  // Procurement context
  procurement?: {
    requisitionId?: string;
    purchaseOrderId?: string;
    categoryId?: string;
    categoryName?: string;
    estimatedValue?: number;
    currency?: string;
    urgency?: DecisionUrgency;
    preferredSuppliers?: string[];
    excludedSuppliers?: string[];
    requiredDeliveryDate?: Date;
    specifications?: Record<string, any>;
    volume?: number;
    unitOfMeasure?: string;
  };

  // Supplier context
  supplier?: {
    supplierId?: string;
    supplierName?: string;
    supplierIds?: string[];
    evaluationCriteria?: Array<{
      criterion: string;
      weight: number;
      threshold?: number;
    }>;
    historicalPerformance?: Record<string, number>;
    riskScore?: number;
    certifications?: string[];
    location?: string;
  };

  // Contract context
  contract?: {
    contractId?: string;
    contractType?: string;
    value?: number;
    currency?: string;
    termMonths?: number;
    renewalDate?: Date;
    keyTerms?: Record<string, any>;
    clauses?: Array<{ id: string; text: string; riskLevel: string }>;
    counterpartyId?: string;
  };

  // Inventory context
  inventory?: {
    warehouseId?: string;
    productId?: string;
    productIds?: string[];
    currentStock?: number;
    reorderPoint?: number;
    maxStock?: number;
    leadTimeDays?: number;
    demandForecast?: number;
    seasonality?: number;
    abcClass?: 'A' | 'B' | 'C';
    unitCost?: number;
    carryingCostRate?: number;
  };

  // Demand forecasting context
  demand?: {
    productId?: string;
    productIds?: string[];
    horizonDays?: number;
    frequency?: 'daily' | 'weekly' | 'monthly';
    seasonalityPeriods?: number[];
    historicalDataPoints?: number;
    externalFactors?: Record<string, any>;
    events?: Array<{ date: Date; impact: number; type: string }>;
  };

  // Price optimization context
  pricing?: {
    productId?: string;
    productIds?: string[];
    currentPrice?: number;
    cost?: number;
    competitorPrices?: Record<string, number>;
    priceElasticity?: number;
    minPrice?: number;
    maxPrice?: number;
    targetMargin?: number;
    volumeDiscounts?: Array<{ minQty: number; discount: number }>;
  };

  // Cash flow context
  cashFlow?: {
    horizonDays?: number;
    scenarios?: Array<{ name: string; probability: number; adjustments: Record<string, number> }>;
    accountsReceivable?: Array<{ customerId: string; amount: number; dueDate: Date; probability: number }>;
    accountsPayable?: Array<{ supplierId: string; amount: number; dueDate: Date }>;
    creditFacilities?: Array<{ facilityId: string; limit: number; used: number; rate: number }>;
  };

  // Risk assessment context
  risk?: {
    entityType: 'supplier' | 'contract' | 'project' | 'investment' | 'counterparty';
    entityId: string;
    riskCategories?: string[];
    riskAppetite?: 'conservative' | 'moderate' | 'aggressive';
    existingMitigations?: string[];
    regulatoryRequirements?: string[];
  };

  // Logistics context
  logistics?: {
    origin?: string;
    destination?: string;
    mode?: 'road' | 'rail' | 'air' | 'sea' | 'multimodal';
    weight?: number;
    volume?: number;
    value?: number;
    hazardous?: boolean;
    temperatureControlled?: boolean;
    deliveryWindow?: { start: Date; end: Date };
    serviceLevel?: number;
  };

  // Production context
  production?: {
    workOrderId?: string;
    productId?: string;
    quantity?: number;
    dueDate?: Date;
    billOfMaterials?: Array<{ partId: string; quantity: number; leadTime: number }>;
    workCenters?: Array<{ id: string; capacity: number; efficiency: number }>;
    constraints?: Record<string, any>;
  };

  // Workforce context
  workforce?: {
    departmentId?: string;
    roleIds?: string[];
    horizonDays?: number;
    demandForecast?: Record<string, number>;
    currentHeadcount?: Record<string, number>;
    skillsMatrix?: Record<string, Record<string, number>>;
    laborCosts?: Record<string, number>;
    overtimePolicy?: any;
  };

  // Sustainability context
  sustainability?: {
    scope?: 'scope1' | 'scope2' | 'scope3' | 'all';
    reportingFramework?: 'ghg' | 'gri' | 'sasb' | 'tcfd' | 'esrs';
    targets?: Array<{ metric: string; target: number; deadline: Date; baseline: number }>;
    currentEmissions?: Record<string, number>;
    initiatives?: Array<{ id: string; name: string; expectedReduction: number; cost: number }>;
  };

  // Custom context
  custom?: Record<string, any>;
}

export interface DecisionContextConstraints {
  budget?: { min: number; max: number; currency: string };
  time?: { deadline: Date; flexibility: number };
  quality?: { minScore: number; criteria: string[] };
  compliance?: { regulations: string[]; certifications: string[] };
  sustainability?: { maxCarbonFootprint: number; minRecycledContent: number };
  risk?: { maxRiskScore: number; categories: string[] };
  capacity?: { min: number; max: number; unit: string };
  geographic?: { allowedRegions: string[]; excludedRegions: string[] };
}

export interface DecisionContextObjectives {
  primary: string;
  secondary: Array<{
    objective: string;
    weight: number;
    target?: number;
    direction: 'maximize' | 'minimize' | 'target';
  }>;
  constraints: DecisionContextConstraints;
}

@Entity('ai_decision_contexts')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'created_at'])
@Index(['model_id', 'status'])
@Index(['reference_id', 'reference_type'])
export class DecisionContext {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'model_id', type: 'uuid', nullable: true })
  model_id: string;

  @ManyToOne(() => DecisionModel, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: DecisionModel;

  @Column({
    name: 'type',
    type: 'enum',
    enum: DecisionContextType,
  })
  type: DecisionContextType;

  @Column({
    name: 'status',
    type: 'enum',
    enum: DecisionContextStatus,
    default: DecisionContextStatus.PENDING,
  })
  status: DecisionContextStatus;

  @Column({ name: 'title', length: 500 })
  title: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({
    name: 'urgency',
    type: 'enum',
    enum: DecisionUrgency,
    default: DecisionUrgency.MEDIUM,
  })
  urgency: DecisionUrgency;

  @Column({ name: 'reference_id', type: 'uuid', nullable: true })
  reference_id: string;

  @Column({ name: 'reference_type', length: 100, nullable: true })
  reference_type: string;

  @Column({ name: 'context_data', type: 'jsonb', nullable: true })
  context_data: DecisionContextData;

  @Column({ name: 'objectives', type: 'jsonb', nullable: true })
  objectives: DecisionContextObjectives;

  @Column({ name: 'constraints', type: 'jsonb', nullable: true })
  constraints: DecisionContextConstraints;

  @Column({ name: 'created_by', type: 'uuid' })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ name: 'assigned_to', type: 'uuid', nullable: true })
  assigned_to: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @Column({ name: 'due_date', type: 'timestamptz', nullable: true })
  due_date: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completed_at: Date;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}