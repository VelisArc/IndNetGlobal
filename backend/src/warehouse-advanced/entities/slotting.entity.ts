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
import { WarehouseEntity } from '../../wms/entities/warehouse.entity';
import { WarehouseZoneEntity } from '../../wms/entities/warehouse-zone.entity';
import { LocationEntity } from '../../wms/entities/location.entity';
import { InventoryEntity } from '../../wms/entities/inventory.entity';

export enum SlottingStrategy {
  VELOCITY_BASED = 'velocity_based',
  FAMILY_GROUPING = 'family_grouping',
  WEIGHT_BASED = 'weight_based',
  DIMENSION_BASED = 'dimension_based',
  SEASONAL = 'seasonal',
  ABC_ANALYSIS = 'abc_analysis',
  CROSS_DOCKING = 'cross_docking',
  RANDOM = 'random',
  HYBRID = 'hybrid',
}

export enum SlottingStatus {
  DRAFT = 'draft',
  PENDING_APPROVAL = 'pending_approval',
  APPROVED = 'approved',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  ROLLED_BACK = 'rolled_back',
}

export interface SlottingConstraints {
  maxWeightPerLocation?: number;
  maxVolumePerLocation?: number;
  minClearanceHeight?: number;
  requireSameFamilyTogether?: boolean;
  requireSameSKUUnitTogether?: boolean;
  avoidHazardousMixing?: boolean;
  temperatureZoneConstraints?: string[];
  accessibilityRequirements?: string[];
}

export interface SlottingRecommendation {
  skuId: string;
  currentLocationId: string;
  recommendedLocationId: string;
  reason: string;
  expectedBenefit: {
    travelDistanceReduction?: number;
    pickEfficiencyGain?: number;
    spaceUtilizationImprovement?: number;
    safetyImprovement?: boolean;
  };
  priority: number;
}

export interface SlottingMetrics {
  totalSKUs: number;
  slottedSKUs: number;
  relocatedSKUs: number;
  travelDistanceBefore: number;
  travelDistanceAfter: number;
  spaceUtilizationBefore: number;
  spaceUtilizationAfter: number;
  pickEfficiencyBefore: number;
  pickEfficiencyAfter: number;
}

@Entity('warehouse_slotting')
@Index(['warehouseId', 'status'])
@Index(['zoneId'])
export class SlottingEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'warehouse_id' })
  warehouseId: string;

  @Column({ name: 'zone_id', nullable: true })
  zoneId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: SlottingStrategy })
  strategy: SlottingStrategy;

  @Column({ type: 'enum', enum: SlottingStatus, default: SlottingStatus.DRAFT })
  status: SlottingStatus;

  @Column({ type: 'jsonb', nullable: true })
  constraints: SlottingConstraints;

  @Column({ type: 'jsonb', nullable: true })
  recommendations: SlottingRecommendation[];

  @Column({ type: 'jsonb', nullable: true })
  metrics: SlottingMetrics;

  @Column({ name: 'analysis_period_days', default: 90 })
  analysisPeriodDays: number;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @Column({ name: 'approved_by', nullable: true })
  approvedBy: string;

  @Column({ name: 'approved_at', type: 'timestamptz', nullable: true })
  approvedAt: Date;

  @Column({ name: 'executed_at', type: 'timestamptz', nullable: true })
  executedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => WarehouseEntity)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: WarehouseEntity;

  @ManyToOne(() => WarehouseZoneEntity)
  @JoinColumn({ name: 'zone_id' })
  zone: WarehouseZoneEntity;
}
