import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type WidgetType = 'metric' | 'chart' | 'table' | 'alert-list' | 'health' | 'gauge';

@Entity('dashboard_widgets')
@Index(['organization_id', 'dashboard_name'])
@Index(['organization_id', 'is_active'])
export class DashboardWidget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  dashboard_name: string;

  @Column({ type: 'enum', enum: ['metric', 'chart', 'table', 'alert-list', 'health', 'gauge'] })
  widget_type: WidgetType;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  config: Record<string, any> | null;

  @Column({ default: 0 })
  position_x: number;

  @Column({ default: 0 })
  position_y: number;

  @Column({ default: 2 })
  width: number;

  @Column({ default: 2 })
  height: number;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
