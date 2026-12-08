import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('ai_consensus_rounds')
@Index(['tenantId', 'status'])
@Index(['swarmId', 'status'])
@Index(['topic', 'status'])
export class ConsensusRound {
  @PrimaryColumn('uuid')
  roundId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 100 })
  swarmId: string;

  @Column({ length: 200 })
  topic: string;

  @Column({ length: 50, default: 'proposing' })
  status: string;

  @Column('jsonb')
  proposals: any[];

  @Column('jsonb', { nullable: true })
  votes: any;

  @Column('jsonb', { nullable: true })
  result: any;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ default: 0 })
  participantCount: number;

  @Column({ default: 0 })
  requiredVotes: number;

  @Column('jsonb', { nullable: true })
  config: any;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}