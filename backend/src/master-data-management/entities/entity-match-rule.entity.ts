import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type MatchAlgorithm = 'exact' | 'fuzzy' | 'phonetic' | 'composite';

/**
 * Entity matching rules used by MDM to decide whether two source records refer
 * to the same real-world entity (e.g. the same supplier registered under two
 * names).
 */
@Entity('mdm_entity_match_rules')
@Index(['organization_id', 'domain', 'is_enabled'])
@Index(['created_at'])
export class EntityMatchRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  domain: string;

  @Column({ length: 200 })
  name: string;

  /**
   * Fields used for matching, e.g. ["name", "gst_number", "email"].
   */
  @Column('simple-json')
  match_fields: string[];

  @Column({ length: 30, default: 'composite' })
  algorithm: MatchAlgorithm;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 80 })
  threshold: number;

  @Column({ type: 'simple-json', nullable: true })
  blocking_keys: string[];

  @Column({ default: true })
  is_enabled: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
