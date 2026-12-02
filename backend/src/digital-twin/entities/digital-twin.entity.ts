import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const TWIN_TYPE = [
  'warehouse',
  'production_line',
  'fleet_vehicle',
  'equipment',
  'facility',
  'supply_chain',
] as const;
export type TwinType = (typeof TWIN_TYPE)[number];

export const TWIN_STATUS = [
  'draft',
  'active',
  'syncing',
  'error',
  'archived',
] as const;
export type TwinStatus = (typeof TWIN_STATUS)[number];

export interface TwinProperty {
  property_id: string;
  name: string;
  value: unknown;
  unit: string;
  data_type: 'string' | 'number' | 'boolean' | 'object';
  last_updated: string;
}

export interface TwinSensor {
  sensor_id: string;
  name: string;
  type: string;
  value: unknown;
  unit: string;
  status: 'online' | 'offline' | 'error';
  last_reading: string;
}

export interface TwinSimulation {
  simulation_id: string;
  name: string;
  type: 'what_if' | 'predictive' | 'optimization';
  status: 'running' | 'completed' | 'failed';
  results: Record<string, unknown>;
  created_at: string;
}

@Entity('digital_twins')
@Index('IDX_digital_twin_org_type', [
  'organization_id',
  'twin_type',
  'created_at',
])
@Index('IDX_digital_twin_org_status', [
  'organization_id',
  'status',
])
export class DigitalTwin {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  twin_id: string;

  @Column({ length: 200 })
  twin_name: string;

  @Column({ type: 'varchar', length: 40 })
  twin_type: TwinType;

  @Column({ type: 'varchar', length: 40, default: 'draft' })
  status: TwinStatus;

  @Column({ length: 200, nullable: true })
  physical_entity_id: string | null;

  @Column({ length: 200, nullable: true })
  physical_entity_name: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  properties: TwinProperty[];

  @Column({ type: 'simple-json', default: '[]' })
  sensors: TwinSensor[];

  @Column({ type: 'simple-json', default: '{}' })
  spatial_data: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '[]' })
  simulations: TwinSimulation[];

  @Column({ type: 'simple-json', default: '{}' })
  relationships: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: Date, nullable: true })
  last_sync_at: string | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  sync_confidence_score: number;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
