import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

@Entity('operational_snapshots')
@Index(['metric_id', 'timestamp'])
@Index(['organization_id', 'timestamp'])
@Index(['period'])
export class OperationalSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  metric_id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'decimal', precision: 24, scale: 6 })
  value: number;

  @Column()
  timestamp: Date;

  @Column({ length: 20 })
  period: string;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  metadata: Record<string, any> | null;

  @CreateDateColumn()
  created_at: Date;
}
