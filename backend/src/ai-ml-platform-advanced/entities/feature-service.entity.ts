import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { FeatureStoreAdvanced } from './feature-store-advanced.entity';

@Entity('feature_services')
@Index(['featureStoreId', 'name'], { unique: true })
@Index(['featureStoreId', 'status'])
export class FeatureService {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  featureStoreId: string;

  @ManyToOne(() => FeatureStoreAdvanced, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'feature_store_id' })
  featureStore: FeatureStoreAdvanced;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  features: Array<{
    featureView: string;
    features: string[];
    rename?: Record<string, string>;
    filter?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  loggingConfig: {
    enabled: boolean;
    destination: 'BIGQUERY' | 'SNOWFLAKE' | 'REDIS' | 'KAFKA' | 'CUSTOM';
    config: Record<string, any>;
    sampleRate: number;
  };

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: 'draft' | 'active' | 'deprecated' | 'archived';

  @Column({ type: 'uuid' })
  createdBy: string;

  @CreateDateColumn()
  createdAt: Date;
}