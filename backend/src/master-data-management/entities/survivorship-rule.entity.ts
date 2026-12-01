import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type SurvivorshipStrategy =
  | 'most_recent'
  | 'most_complete'
  | 'trusted_source'
  | 'consensus'
  | 'highest_quality'
  | 'manual';

/**
 * Survivorship rules decide which source value wins for each attribute of a
 * golden record when multiple sources disagree.
 */
@Entity('mdm_survivorship_rules')
@Index(['organization_id', 'domain', 'is_enabled'])
@Index(['organization_id', 'domain', 'field', 'priority'])
@Index(['created_at'])
export class SurvivorshipRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  domain: string;

  @Column({ length: 200 })
  field: string;

  @Column({ length: 40, default: 'most_recent' })
  strategy: SurvivorshipStrategy;

  @Column({ type: 'int', default: 0 })
  priority: number;

  /**
   * Preferred source systems in priority order, e.g. ["erp", "crm", "portal"].
   */
  @Column('simple-json')
  preferred_sources: string[];

  @Column({ default: true })
  is_enabled: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
