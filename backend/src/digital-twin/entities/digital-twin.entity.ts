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
import { Warehouse } from '../../wms/entities/warehouse.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { DigitalTwinAssetEntity } from './digital-twin-asset.entity';
import { DigitalTwinSimulationEntity } from './digital-twin-simulation.entity';

export enum TwinType {
  SUPPLY_CHAIN_NETWORK = 'supply_chain_network',
  WAREHOUSE = 'warehouse',
  PRODUCTION_LINE = 'production_line',
  LOGISTICS_NETWORK = 'logistics_network',
  PRODUCT_LIFECYCLE = 'product_lifecycle',
  ASSET = 'asset',
  PROCESS = 'process',
  FACILITY = 'facility',
}

export enum TwinStatus {
  DESIGN = 'design',
  BUILDING = 'building',
  ACTIVE = 'active',
  SIMULATING = 'simulating',
  PAUSED = 'paused',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum SimulationType {
  WHAT_IF = 'what_if',
  OPTIMIZATION = 'optimization',
  PREDICTIVE = 'predictive',
  STRESS_TEST = 'stress_test',
  CAPACITY_PLANNING = 'capacity_planning',
  SCENARIO_ANALYSIS = 'scenario_analysis',
  MONTE_CARLO = 'monte_carlo',
  DISCRETE_EVENT = 'discrete_event',
}

export enum SimulationStatus {
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum EntityRole {
  NODE = 'node',
  EDGE = 'edge',
  RESOURCE = 'resource',
  CONSTRAINT = 'constraint',
  PARAMETER = 'parameter',
  KPI = 'kpi',
}

export enum SyncFrequency {
  REAL_TIME = 'real_time',
  NEAR_REAL_TIME = 'near_real_time',
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  ON_DEMAND = 'on_demand',
}

export type DigitalTwinConfiguration = Record<string, any>;
export type DigitalTwinMetadata = Record<string, any>;

@Entity('dt_digital_twins')
@Index(['organization_id', 'twin_type', 'status'])
@Index(['organization_id', 'name'])
@Index(['twin_code', 'organization_id'], { unique: true })
export class DigitalTwin {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  twin_code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: TwinType })
  twin_type: TwinType;

  @Column({ type: 'enum', enum: TwinStatus, default: TwinStatus.DESIGN })
  status: TwinStatus;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  parent_twin_id: string;

  @ManyToOne(() => DigitalTwin, { nullable: true })
  @JoinColumn({ name: 'parent_twin_id' })
  parent_twin: DigitalTwin;

  @OneToMany(() => DigitalTwin, (dt) => dt.parent_twin)
  child_twins: DigitalTwin[];

  @Column({ type: 'jsonb', nullable: true })
  geometry: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  topology: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  physics_model: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  data_sources: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  synchronization_config: Record<string, any>;

  @Column({ name: 'is_template', type: 'boolean', default: false })
  isTemplate: boolean;

  @Column({ name: 'sync_frequency', type: 'enum', enum: SyncFrequency, default: SyncFrequency.HOURLY })
  sync_frequency: SyncFrequency;

  @Column({ name: 'last_sync_at', type: 'timestamptz', nullable: true })
  last_sync_at: Date;

  @Column({ name: 'next_sync_at', type: 'timestamptz', nullable: true })
  next_sync_at: Date | null;

  @Column({ name: 'sync_status', type: 'varchar', length: 30, default: 'pending' })
  sync_status: string;

  @Column({ name: 'sync_error', type: 'text', nullable: true })
  sync_error: string;

  @Column({ name: 'kpi_definitions', type: 'jsonb', nullable: true })
  kpiDefinitions: Array<Record<string, any>>;

  @Column({ name: 'alert_rules', type: 'jsonb', nullable: true })
  alertRules: Array<Record<string, any>>;

  @Column({ name: 'template_id', type: 'uuid', nullable: true })
  templateId: string;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string;

  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy: string;

  @Column({ type: 'jsonb', nullable: true })
  visualization_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => TwinEntity, (e) => e.twin)
  entities: TwinEntity[];

  @OneToMany(() => TwinConnection, (c) => c.twin)
  connections: TwinConnection[];

  @OneToMany(() => Simulation, (s) => s.twin)
  legacySimulations: Simulation[];

  @OneToMany(() => DigitalTwinSimulationEntity, (simulation) => simulation.digitalTwin)
  simulations: DigitalTwinSimulationEntity[];

  @OneToMany(() => DigitalTwinAssetEntity, (asset) => asset.digitalTwin)
  assets: DigitalTwinAssetEntity[];

  @OneToMany(() => TwinSensor, (s) => s.twin)
  sensors: TwinSensor[];

  get is_active(): boolean {
    return this.status === TwinStatus.ACTIVE;
  }
}

@Entity('dt_twin_entities')
@Index(['twin_id', 'entity_role'])
@Index(['twin_id', 'external_id'])
@Index(['master_record_id'])
export class TwinEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  twin_id: string;

  @ManyToOne(() => DigitalTwin, (dt) => dt.entities, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'twin_id' })
  twin: DigitalTwin;

  @Column({ type: 'enum', enum: EntityRole })
  entity_role: EntityRole;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  external_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  master_record_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  warehouse_id: string;

  @ManyToOne(() => Warehouse, { nullable: true })
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  supplier_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'jsonb', nullable: true })
  properties: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  state: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  constraints: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  kpis: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  geometry: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('dt_twin_connections')
@Index(['twin_id', 'source_entity_id'])
@Index(['twin_id', 'target_entity_id'])
export class TwinConnection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  twin_id: string;

  @ManyToOne(() => DigitalTwin, (dt) => dt.connections, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'twin_id' })
  twin: DigitalTwin;

  @Column({ type: 'uuid' })
  @Index()
  source_entity_id: string;

  @ManyToOne(() => TwinEntity, { nullable: true })
  @JoinColumn({ name: 'source_entity_id' })
  source_entity: TwinEntity;

  @Column({ type: 'uuid' })
  @Index()
  target_entity_id: string;

  @ManyToOne(() => TwinEntity, { nullable: true })
  @JoinColumn({ name: 'target_entity_id' })
  target_entity: TwinEntity;

  @Column({ type: 'varchar', length: 100 })
  connection_type: string;

  @Column({ type: 'jsonb', nullable: true })
  properties: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  flow_properties: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  constraints: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('dt_simulations')
@Index(['twin_id', 'simulation_type', 'status'])
@Index(['organization_id', 'status'])
@Index(['simulation_number', 'organization_id'], { unique: true })
export class Simulation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  simulation_number: string;

  @Column({ type: 'uuid' })
  @Index()
  twin_id: string;

  @ManyToOne(() => DigitalTwin, (dt) => dt.legacySimulations)
  @JoinColumn({ name: 'twin_id' })
  twin: DigitalTwin;

  @Column({ type: 'enum', enum: SimulationType })
  simulation_type: SimulationType;

  @Column({ type: 'enum', enum: SimulationStatus, default: SimulationStatus.QUEUED })
  status: SimulationStatus;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  input_parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  initial_conditions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  output_results: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  kpi_results: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  charts_data: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  duration_seconds: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  initiated_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'initiated_by_id' })
  initiated_by: User;

  @Column({ type: 'jsonb', nullable: true })
  error_details: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => SimulationStep, (s) => s.simulation)
  steps: SimulationStep[];
}

@Entity('dt_simulation_steps')
@Index(['simulation_id', 'step_number'])
export class SimulationStep {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  simulation_id: string;

  @ManyToOne(() => Simulation, (s) => s.steps, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'simulation_id' })
  simulation: Simulation;

  @Column({ type: 'int' })
  step_number: number;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'jsonb', nullable: true })
  input_state: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  output_state: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  events: Record<string, any>;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  duration_seconds: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;
}

export enum SensorType {
  TEMPERATURE = 'temperature',
  HUMIDITY = 'humidity',
  PRESSURE = 'pressure',
  VIBRATION = 'vibration',
  FLOW = 'flow',
  LEVEL = 'level',
  WEIGHT = 'weight',
  POSITION = 'position',
  MOTION = 'motion',
  PROXIMITY = 'proximity',
  RFID = 'rfid',
  CAMERA = 'camera',
  CUSTOM = 'custom',
}

export enum SensorStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
  ERROR = 'error',
  CALIBRATING = 'calibrating',
}

@Entity('dt_twin_sensors')
@Index(['twin_id', 'sensor_type', 'status'])
@Index(['entity_id', 'status'])
export class TwinSensor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  twin_id: string;

  @ManyToOne(() => DigitalTwin, (dt) => dt.sensors)
  @JoinColumn({ name: 'twin_id' })
  twin: DigitalTwin;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  entity_id: string;

  @ManyToOne(() => TwinEntity, { nullable: true })
  @JoinColumn({ name: 'entity_id' })
  entity: TwinEntity;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  sensor_code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'enum', enum: SensorType })
  sensor_type: SensorType;

  @Column({ type: 'enum', enum: SensorStatus, default: SensorStatus.ACTIVE })
  status: SensorStatus;

  @Column({ type: 'varchar', length: 50, nullable: true })
  unit_of_measure: string;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  min_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  max_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  precision: number;

  @Column({ type: 'int', default: 60 })
  sampling_interval_seconds: number;

  @Column({ type: 'jsonb', nullable: true })
  calibration_data: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  location: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => SensorReading, (r) => r.sensor)
  readings: SensorReading[];
}

@Entity('dt_sensor_readings')
@Index(['sensor_id', 'timestamp'])
@Index(['organization_id', 'timestamp'])
export class SensorReading {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  sensor_id: string;

  @ManyToOne(() => TwinSensor, (s) => s.readings, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sensor_id' })
  sensor: TwinSensor;

  @Column({ type: 'timestamp' })
  @Index()
  timestamp: Date;

  @Column({ type: 'decimal', precision: 18, scale: 6 })
  value: number;

  @Column({ type: 'jsonb', nullable: true })
  quality: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;
}

export enum ScenarioStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

@Entity('dt_scenarios')
@Index(['organization_id', 'twin_id', 'status'])
@Index(['scenario_code', 'organization_id'], { unique: true })
export class Scenario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  scenario_code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid' })
  @Index()
  twin_id: string;

  @ManyToOne(() => DigitalTwin)
  @JoinColumn({ name: 'twin_id' })
  twin: DigitalTwin;

  @Column({ type: 'enum', enum: ScenarioStatus, default: ScenarioStatus.DRAFT })
  status: ScenarioStatus;

  @Column({ type: 'jsonb', nullable: true })
  base_parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  modified_parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  assumptions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  results: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  comparison_results: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  baseline_scenario_id: string;

  @ManyToOne(() => Scenario, { nullable: true })
  @JoinColumn({ name: 'baseline_scenario_id' })
  baseline_scenario: Scenario;

  @OneToMany(() => Scenario, (s) => s.baseline_scenario)
  derived_scenarios: Scenario[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum OptimizationObjective {
  MINIMIZE_COST = 'minimize_cost',
  MAXIMIZE_THROUGHPUT = 'maximize_throughput',
  MINIMIZE_LEAD_TIME = 'minimize_lead_time',
  MAXIMIZE_UTILIZATION = 'maximize_utilization',
  MINIMIZE_INVENTORY = 'minimize_inventory',
  MAXIMIZE_SERVICE_LEVEL = 'maximize_service_level',
  MINIMIZE_CARBON = 'minimize_carbon',
  MULTI_OBJECTIVE = 'multi_objective',
}

export enum OptimizationStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

@Entity('dt_optimizations')
@Index(['organization_id', 'twin_id', 'status'])
@Index(['optimization_number', 'organization_id'], { unique: true })
export class Optimization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  optimization_number: string;

  @Column({ type: 'uuid' })
  @Index()
  twin_id: string;

  @ManyToOne(() => DigitalTwin)
  @JoinColumn({ name: 'twin_id' })
  twin: DigitalTwin;

  @Column({ type: 'enum', enum: OptimizationObjective })
  objective: OptimizationObjective;

  @Column({ type: 'enum', enum: OptimizationStatus, default: OptimizationStatus.PENDING })
  status: OptimizationStatus;

  @Column({ type: 'jsonb', nullable: true })
  constraints: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  variables: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  bounds: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  initial_guess: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  optimal_solution: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  optimal_value: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  convergence_data: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  pareto_front: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  duration_seconds: number;

  @Column({ type: 'int', default: 0 })
  iterations: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  initiated_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'initiated_by_id' })
  initiated_by: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

// Compatibility names used by the operational digital-twin services.
export { DigitalTwin as DigitalTwinEntity, TwinType as DigitalTwinType, TwinStatus as DigitalTwinStatus };
