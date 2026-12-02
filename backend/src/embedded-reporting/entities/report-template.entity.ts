import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * A reusable report layout template (styles, header/footer, branding) that can
 * be applied to report definitions for consistent output styling.
 */
@Entity('embedded_report_templates')
@Index(['organization_id', 'module'])
@Index(['is_default'])
export class ReportTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ name: 'module', length: 100 })
  module: string;

  @Column({ type: 'jsonb', nullable: true })
  layout: Record<string, unknown>;

  @Column({ type: 'jsonb', nullable: true })
  styles: Record<string, unknown>;

  @Column({ name: 'is_default', type: 'boolean', default: false })
  is_default: boolean;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
