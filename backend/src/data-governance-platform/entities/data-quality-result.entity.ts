import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { DataQualityRule } from './data-quality-rule.entity';
import { DataAsset } from './data-asset.entity';
import { Organization } from '../../iam/entities/organization.entity';

@Entity('data_quality_results')
@Index(['ruleId', 'executedAt'])
@Index(['assetId', 'executedAt'])
@Index(['organizationId', 'result'])
export class DataQualityResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  ruleId: string;

  @ManyToOne(() => DataQualityRule, (r) => r.results, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'rule_id' })
  rule: DataQualityRule;

  @Column({ type: 'uuid' })
  assetId: string;

  @ManyToOne(() => DataAsset, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'asset_id' })
  asset: DataAsset;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: Date })
  executedAt: Date;

  @Column({ type: 'varchar', length: 20 })
  result: 'pass' | 'fail' | 'warning';

  @Column({ type: 'decimal', precision: 10, scale: 6 })
  score: number;

  @Column({ type: 'simple-json', default: '{}' })
  metrics: {
    totalRecords: number;
    validRecords: number;
    invalidRecords: number;
    nullCount: number;
    duplicateCount: number;
    threshold: number;
    actualValue: number;
  };

  @Column({ type: 'simple-json', default: '[]' })
  violations: Array<{
    recordId: string;
    column: string;
    value: unknown;
    expected: unknown;
    message: string;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  samples: {
    passing: Array<Record<string, unknown>>;
    failing: Array<Record<string, unknown>>;
  };

  @Column({ type: 'int' })
  durationMs: number;

  @Column({ type: 'text', nullable: true })
  error: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}