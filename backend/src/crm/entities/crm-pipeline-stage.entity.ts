import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Per-organisation, configurable pipeline definition. Seeded with the canonical
 * six stages on first read so win probabilities are data, not hard-coded
 * constants. `name` matches the `stage` enum on `crm_opportunities`; custom
 * organisations may only retune probability, ordering and activation;
 */
@Entity('crm_pipeline_stages')
@Check(
  'CHK_crm_pipeline_stages_probability',
  'default_probability >= 0 AND default_probability <= 100',
)
@Check('CHK_crm_pipeline_stages_flags', '(is_won = false OR is_lost = false)')
@Index('UQ_crm_pipeline_stages_name', ['organization_id', 'name'], {
  unique: true,
})
@Index('IDX_crm_pipeline_stages_order', ['organization_id', 'sort_order'])
export class CrmPipelineStage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  name: string;

  @Column({ type: 'int', default: 1 })
  sort_order: number;

  @Column({ type: 'int', default: 0 })
  default_probability: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_won: boolean;

  @Column({ type: 'boolean', default: false })
  is_lost: boolean;

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
