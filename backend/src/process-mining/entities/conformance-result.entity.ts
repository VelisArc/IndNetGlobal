import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type ConformanceVerdict = 'conforming' | 'non_conforming' | 'partially_conforming';

/**
 * Conformance checking result for a single case against a process model:
 * whether the observed trace matches the allowed behaviour and where it
 * deviates.
 */
@Entity('pm_conformance_results')
@Index(['organization_id', 'model_id'])
@Index(['organization_id', 'case_id'])
@Index(['organization_id', 'verdict'])
@Index(['created_at'])
export class ConformanceResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  model_id: string;

  @Column({ length: 100 })
  case_id: string;

  @Column({ length: 30 })
  verdict: ConformanceVerdict;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  fitness_score: number;

  /**
   * Deviations observed, e.g. skipped activities, out-of-order steps, extra steps.
   */
  @Column('simple-json')
  deviations: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  observed_trace: string[];

  @Column({ type: 'simple-json', nullable: true })
  expected_trace: string[];

  @CreateDateColumn()
  created_at: Date;
}
