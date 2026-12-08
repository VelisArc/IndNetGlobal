import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('feature_vectors')
@Index(['tenantId', 'entityType', 'entityId'])
@Index(['tenantId', 'modelId', 'computedAt'])
@Index(['featureName', 'tenantId'])
export class FeatureVector {
  @PrimaryColumn('uuid')
  vectorId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 100, nullable: true })
  modelId: string;

  @Column({ length: 100 })
  entityType: string;

  @Column({ length: 100 })
  entityId: string;

  @Column({ length: 100 })
  featureName: string;

  @Column({ length: 50 })
  category: string;

  @Column('decimal', { precision: 10, scale: 6 })
  value: number;

  @Column('decimal', { precision: 5, scale: 4, nullable: true })
  importance: number;

  @Column('decimal', { precision: 5, scale: 4, nullable: true })
  driftScore: number;

  @Column('jsonb', { nullable: true })
  metadata: any;

  @Column({ name: 'computed_at' })
  computedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}