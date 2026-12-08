import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum DigitalTwinStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  SIMULATING = 'simulating',
  ARCHIVED = 'archived',
}

export enum DigitalTwinType {
  END_TO_END = 'end_to_end',
  NETWORK = 'network',
  INVENTORY = 'inventory',
  LOGISTICS = 'logistics',
  MANUFACTURING = 'manufacturing',
}

export enum SimulationStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

@Entity('scdt_digital_twins')
@Index(['organizationId', 'status'])
export class DigitalTwin {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organizationId: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'enum', enum: DigitalTwinType, default: DigitalTwinType.END_TO_END })
  type: DigitalTwinType;

  @Column({ type: 'enum', enum: DigitalTwinStatus, default: DigitalTwinStatus.DRAFT })
  status: DigitalTwinStatus;

  @Column({ type: 'simple-json', nullable: true })
  configuration: Record<string, unknown> | null;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => TwinEntity, (entity) => entity.twin)
  entities: TwinEntity[];

  @OneToMany(() => SimulationRun, (run) => run.twin)
  simulationRuns: SimulationRun[];

  @OneToMany(() => OptimizationScenario, (scenario) => scenario.twin)
  optimizationScenarios: OptimizationScenario[];
}

@Entity('scdt_twin_entities')
@Index(['twinId', 'entityType'])
export class TwinEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  twinId: string;

  @Column({ type: 'varchar', length: 100 })
  organizationId: string;

  @Column({ type: 'varchar', length: 100 })
  entityType: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'simple-json', nullable: true })
  attributes: Record<string, unknown> | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => DigitalTwin, (twin) => twin.entities, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'twinId' })
  twin: DigitalTwin;
}

@Entity('scdt_twin_relationships')
@Index(['twinId'])
export class TwinRelationship {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  twinId: string;

  @Column({ type: 'varchar', length: 100 })
  organizationId: string;

  @Column({ type: 'uuid' })
  sourceEntityId: string;

  @Column({ type: 'uuid' })
  targetEntityId: string;

  @Column({ type: 'varchar', length: 100 })
  relationshipType: string;

  @Column({ type: 'simple-json', nullable: true })
  properties: Record<string, unknown> | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('scdt_simulation_runs')
@Index(['twinId', 'status'])
export class SimulationRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  twinId: string;

  @Column({ type: 'varchar', length: 100 })
  organizationId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  name: string | null;

  @Column({ type: 'enum', enum: SimulationStatus, default: SimulationStatus.PENDING })
  status: SimulationStatus;

  @Column({ type: 'simple-json', nullable: true })
  parameters: Record<string, unknown> | null;

  @Column({ type: 'simple-json', nullable: true })
  results: Record<string, unknown> | null;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string | null;

  @Column({ type: Date, nullable: true })
  startedAt: Date | null;

  @Column({ type: Date, nullable: true })
  completedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => DigitalTwin, (twin) => twin.simulationRuns, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'twinId' })
  twin: DigitalTwin;
}

@Entity('scdt_optimization_scenarios')
@Index(['twinId'])
export class OptimizationScenario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  twinId: string;

  @Column({ type: 'varchar', length: 100 })
  organizationId: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'simple-json', nullable: true })
  objectives: Record<string, unknown> | null;

  @Column({ type: 'simple-json', nullable: true })
  constraints: Record<string, unknown> | null;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => DigitalTwin, (twin) => twin.optimizationScenarios, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'twinId' })
  twin: DigitalTwin;
}

@Entity('scdt_optimization_results')
@Index(['scenarioId'])
export class OptimizationResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  scenarioId: string;

  @Column({ type: 'varchar', length: 100 })
  organizationId: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  objectiveValue: number;

  @Column({ type: 'simple-json', nullable: true })
  solution: Record<string, unknown> | null;

  @Column({ type: 'simple-json', nullable: true })
  metrics: Record<string, unknown> | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
