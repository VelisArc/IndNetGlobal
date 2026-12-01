import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type QualityDimension =
  | 'completeness'
  | 'accuracy'
  | 'consistency'
  | 'timeliness'
  | 'uniqueness'
  | 'validity';

/**
 * Data quality scores per golden record and dimension, computed by MDM so data
 * stewards can prioritize remediation.
 */
@Entity('mdm_data_quality_scores')
@Index(['organization_id', 'domain', 'entity_id'])
@Index(['organization_id', 'dimension'])
@Index(['computed_at'])
export class DataQualityScore {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  domain: string;

  @Column({ length: 100 })
  entity_id: string;

  @Column({ length: 40 })
  dimension: QualityDimension;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  score: number;

  @Column({ type: 'simple-json', nullable: true })
  details: Record<string, any>;

  @CreateDateColumn()
  computed_at: Date;
}
