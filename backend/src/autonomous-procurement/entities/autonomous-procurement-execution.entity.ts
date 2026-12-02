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
import { AutonomousProcurementPolicy } from './autonomous-procurement-policy.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { Supplier } from '../../supplier-lifecycle-management/entities/supplier.entity';

export enum AutonomousExecutionStatus {
  PENDING = 'pending',
  ANALYZING = 'analyzing',
  SOURCING = 'sourcing',
  NEGOTIATING = 'negotiating',
  APPROVAL_REQUIRED = 'approval_required',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  ORDERING = 'ordering',
  ORDERED = 'ordered',
  PARTIALLY_RECEIVED = 'partially_received',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum ExecutionTriggerType {
  SCHEDULED = 'scheduled',
  REORDER_POINT = 'reorder_point',
  DEMAND_FORECAST = 'demand_forecast',
  CONTRACT_RENEWAL = 'contract_renewal',
  SPOT_BUY = 'spot_buy',
  EMERGENCY = 'emergency',
  USER_INITIATED = 'user_initiated',
  API_TRIGGERED = 'api_triggered',
}

@Entity('autonomous_procurement_executions')
@Index(['organizationId', 'status'])
@Index(['policyId', 'status'])
@Index(['triggerType', 'createdAt'])
@Index(['supplierId', 'status'])
export class AutonomousProcurementExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  policyId: string;

  @ManyToOne(() => AutonomousProcurementPolicy)
  @JoinColumn({ name: 'policy_id' })
  policy: AutonomousProcurementPolicy;

  @Column({
    type: 'enum',
    enum: ExecutionTriggerType,
    default: ExecutionTriggerType.SCHEDULED,
  })
  triggerType: ExecutionTriggerType;

  @Column({
    type: 'enum',
    enum: AutonomousExecutionStatus,
    default: AutonomousExecutionStatus.PENDING,
  })
  status: AutonomousExecutionStatus;

  @Column({ type: 'uuid', nullable: true })
  productId: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  supplierId: string;

  @ManyToOne(() => Supplier)
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({ type: 'jsonb' })
  requestDetails: {
    quantity: number;
    unitOfMeasure: string;
    requiredBy: Date;
    specifications: Record<string, any>;
    deliveryLocation: string;
    budgetCode: string;
    costCenter: string;
    projectCode?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  sourcingResults: {
    suppliersEvaluated: number;
    quotesReceived: number;
    bestQuote: {
      supplierId: string;
      supplierName: string;
      unitPrice: number;
      currency: string;
      leadTimeDays: number;
      terms: string;
      score: number;
    };
    alternatives: Array<{
      supplierId: string;
      supplierName: string;
      unitPrice: number;
      currency: string;
      leadTimeDays: number;
      score: number;
    }>;
    marketAnalysis: {
      avgMarketPrice: number;
      priceTrend: string;
      supplyRisk: string;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  negotiationResults: {
    rounds: number;
    initialPrice: number;
    finalPrice: number;
    savings: number;
    savingsPercentage: number;
    termsAgreed: Record<string, any>;
    aiNegotiationUsed: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  approvalDetails: {
    required: boolean;
    approvers: Array<{
      userId: string;
      role: string;
      status: 'pending' | 'approved' | 'rejected';
      comment?: string;
      decidedAt?: Date;
    }>;
    escalated: boolean;
    escalatedTo?: string;
    autoApproved: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  orderDetails: {
    purchaseOrderNumber: string;
    purchaseOrderId: string;
    orderDate: Date;
    expectedDeliveryDate: Date;
    totalAmount: number;
    currency: string;
    termsAndConditions: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  receiptDetails: {
    receivedQuantity: number;
    receivedDate: Date;
    qualityCheckStatus: 'passed' | 'failed' | 'pending';
    qualityNotes: string;
    discrepancyReported: boolean;
    discrepancyDetails?: string;
  };

  @Column({ type: 'jsonb', default: {} })
  aiInsights: {
    confidenceScore: number;
    riskScore: number;
    recommendation: string;
    reasoning: string;
    alternativeStrategies: string[];
    marketIntelligence: Record<string, any>;
    supplierIntelligence: Record<string, any>;
  };

  @Column({ type: 'jsonb', default: {} })
  performanceMetrics: {
    cycleTimeHours: number;
    sourcingTimeHours: number;
    negotiationTimeHours: number;
    approvalTimeHours: number;
    totalCost: number;
    budgetVariance: number;
    savingsAchieved: number;
    qualityScore: number;
    onTimeDelivery: boolean;
  };

  @Column({ type: 'jsonb', default: [] })
  auditTrail: Array<{
    timestamp: Date;
    action: string;
    actor: string;
    actorType: 'user' | 'system' | 'ai';
    details: Record<string, any>;
    previousStatus?: string;
    newStatus?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: {
    code: string;
    message: string;
    stage: string;
    recoverable: boolean;
    retryCount: number;
    lastRetryAt?: Date;
  };

  @Column({ type: 'uuid', nullable: true })
  initiatedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'initiated_by_id' })
  initiatedBy: User;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by_id' })
  approvedBy: User;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'int', default: 0 })
  retryCount: number;

  @Column({ type: 'boolean', default: false })
  isRetry: boolean;

  @Column({ type: 'uuid', nullable: true })
  parentExecutionId: string;

  @ManyToOne(() => AutonomousProcurementExecution)
  @JoinColumn({ name: 'parent_execution_id' })
  parentExecution: AutonomousProcurementExecution;

  @OneToMany(() => AutonomousProcurementExecution, (e) => e.parentExecution)
  childExecutions: AutonomousProcurementExecution[];
}