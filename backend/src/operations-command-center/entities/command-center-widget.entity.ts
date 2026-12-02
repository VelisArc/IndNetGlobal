import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export const WIDGET_TYPE = ['kpi', 'chart', 'list', 'alerts'] as const;
export type WidgetType = (typeof WIDGET_TYPE)[number];

export const WIDGET_MODULE = [
  'procurement',
  'inventory',
  'quality',
  'shipment',
  'finance',
  'contract-renewal',
  'returns',
  'sales',
  'production',
  'platform',
] as const;
export type WidgetModule = (typeof WIDGET_MODULE)[number];

@Entity('command_center_widgets')
@Index(['organization_id'])
@Index(['module'])
@Index(['is_active'])
export class CommandCenterWidget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 150 })
  name: string;

  @Column({
    type: 'enum',
    enum: WIDGET_TYPE,
  })
  widget_type: WidgetType;

  @Column({
    type: 'enum',
    enum: WIDGET_MODULE,
    nullable: true,
  })
  module: WidgetModule | null;

  @Column({ type: 'simple-json', nullable: true })
  config: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  position: { x: number; y: number; w: number; h: number };

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: 300 })
  refresh_interval_seconds: number;

  @Column({ length: 100, nullable: true })
  created_by: string;

  @Column({ length: 100, nullable: true })
  updated_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
