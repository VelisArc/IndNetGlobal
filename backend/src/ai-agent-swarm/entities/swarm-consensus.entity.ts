import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { SwarmTask } from './swarm-task.entity';

export const CONSENSUS_STATUS = [
  'proposing',
  'voting',
  'reached',
  'rejected',
  'timeout',
] as const;

export type ConsensusStatus = (typeof CONSENSUS_STATUS)[number];

export const CONSENSUS_MECHANISM = [
  'majority',
  'unanimous',
  'weighted',
  'plurality',
  'veto',
] as const;

export type ConsensusMechanism = (typeof CONSENSUS_MECHANISM)[number];

@Entity('swarm_consensus')
@Index(['organization_id'])
@Index(['task_id'])
@Index(['status'])
@Index(['mechanism'])
@Index(['created_at'])
export class SwarmConsensus {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  task_id: string;

  @ManyToOne(() => SwarmTask)
  @JoinColumn({ name: 'task_id' })
  task: SwarmTask;

  @Column({ length: 30, default: 'proposing' })
  status: ConsensusStatus;

  @Column({ length: 30, default: 'majority' })
  mechanism: ConsensusMechanism;

  @Column({ type: 'simple-json', nullable: true })
  proposal: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  decision: Record<string, any>;

  @Column({ default: 0 })
  required_votes: number;

  @Column({ default: 0 })
  received_votes: number;

  @Column({ type: 'simple-json', nullable: true })
  votes: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  voter_weights: Record<string, number>;

  @Column({ type: 'simple-json', nullable: true })
  voter_confidence: Record<string, number>;

  @Column({ default: 0 })
  confidence_score: number;

  @Column({ type: 'simple-json', nullable: true })
  dissenting_opinions: Record<string, any>;

  @Column({ nullable: true, type: Date })
  reached_at: Date | null;

  @Column({ nullable: true, type: Date })
  expires_at: Date | null;

  @Column()
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
