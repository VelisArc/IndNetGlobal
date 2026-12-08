import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('predictive_insights')
@Index(['tenantId', 'modelId', 'createdAt'])
@Index(['tenantId', 'module', 'createdAt'])
export class PredictiveInsight {
  @PrimaryColumn('uuid')
  insightId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 100 })
  modelId: string;

  @Column({ length: 200 })
  title: string;

  @Column('text')
  description: string;

  @Column('jsonb')
  prediction: any;

  @Column('decimal', { precision: 5, scale: 4 })
  confidence: number;

  @Column('decimal', { precision: 5, scale: 4 })
  impactScore: number;

  @Column({ length: 50 })
  timeHorizon: string;

  @Column({ length: 100 })
  module: string;

  @Column('jsonb', { nullable: true })
  recommendedActions: string[];

  @Column('jsonb', { nullable: true })
  metadata: any;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}