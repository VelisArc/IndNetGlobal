import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity({ name: 'iot_edge_telemetry' })
@Index(['organization_id', 'device_id', 'timestamp'])
@Index(['organization_id', 'metric_name'])
@Index(['organization_id', 'timestamp'])
export class EdgeTelemetry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'varchar', length: 200, name: 'device_id' })
  deviceId: string;

  @Column({ type: 'varchar', length: 200, name: 'device_name', nullable: true })
  deviceName: string | null;

  @Column({ type: 'varchar', length: 200, name: 'metric_name' })
  metricName: string;

  @Column({ type: 'float', name: 'value' })
  value: number;

  @Column({ type: 'varchar', length: 50, name: 'unit', nullable: true })
  unit: string | null;

  @Column({ type: 'jsonb', name: 'dimensions', default: '{}' })
  dimensions: Record<string, string>;

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'timestamp with time zone', name: 'timestamp' })
  timestamp: Date;

  @Column({ type: 'timestamp with time zone', name: 'received_at' })
  receivedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
