import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * One candidate answer to a decision. `score` is the weighted composite the
 * service computes from benefit/cost/risk, so the ranking is reproducible in the
 * UI rather than an opinion.
 */
@Entity('decision_options')
@Index('IDX_decision_option_org', ['organization_id', 'decision_id'])
export class DecisionOption {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  decision_id: string;

  @Column({ length: 240 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  pros: string;

  @Column({ type: 'text', nullable: true })
  cons: string;

  /** Expected benefit / value, in whatever unit the owner scores. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  benefit_score: number;

  /** Implementation or running cost. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  cost_score: number;

  /** Delivery / execution risk. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  risk_score: number;

  /** Composite score, normalised so the best option is not always 100. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  score: number;

  @Column({ default: false })
  selected: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}