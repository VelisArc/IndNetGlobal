import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ROBOT_STATUS = [
  'idle',
  'active',
  'charging',
  'maintenance',
  'error',
  'offline',
] as const;
export type RobotStatus = (typeof ROBOT_STATUS)[number];

export const ROBOT_TYPE = [
  'agv',
  'amr',
  'picking_arm',
  'pallet_mover',
  'sorting_robot',
  'inspection_drone',
] as const;
export type RobotType = (typeof ROBOT_TYPE)[number];

export interface RobotTask {
  task_id: string;
  task_type: 'pick' | 'place' | 'transport' | 'sort' | 'inspect' | 'charge';
  status: 'pending' | 'assigned' | 'in_progress' | 'completed' | 'failed';
  assigned_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  source_location: string | null;
  destination_location: string | null;
  items: any[];
}

export interface RobotPosition {
  x: number;
  y: number;
  z: number;
  zone: string;
  timestamp: string;
}

@Entity('warehouse_robots')
@Index('IDX_warehouse_robot_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_warehouse_robot_org_type', [
  'organization_id',
  'robot_type',
])
@Index('IDX_warehouse_robot_org_warehouse', [
  'organization_id',
  'warehouse_id',
])
export class WarehouseRobot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  robot_id: string;

  @Column({ length: 200 })
  robot_name: string;

  @Column({ type: 'varchar', length: 40 })
  robot_type: RobotType;

  @Column({ type: 'varchar', length: 40, default: 'idle' })
  status: RobotStatus;

  @Column({ length: 200, nullable: true })
  warehouse_id: string | null;

  @Column({ length: 200, nullable: true })
  warehouse_name: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  current_position: RobotPosition;

  @Column({ type: 'simple-json', default: '[]' })
  tasks: RobotTask[];

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  battery_level: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_distance_traveled: number;

  @Column({ type: 'int', default: 0 })
  total_tasks_completed: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_tasks_failed: number;

  @Column({ type: Date, nullable: true })
  last_maintenance_date: string | null;

  @Column({ type: Date, nullable: true })
  next_maintenance_due: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  capabilities: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
