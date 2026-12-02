import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { DataClassification as ClassificationLevel } from './data-asset.entity';

export enum ClassificationMethod {
  MANUAL = 'manual',
  RULE_BASED = 'rule_based',
  ML_BASED = 'ml_based',
  PATTERN_MATCH = 'pattern_match',
  INHERITED = 'inherited',
  EXTERNAL = 'external',
}

@Entity('data_classifications')
@Index(['organizationId', 'level'])
@Index(['assetId'])
export class DataClassificationRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  assetId: string;

  @Column({ type: 'uuid', nullable: true })
  classifiedById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'classified_by_id' })
  classifiedBy: User;

  @Column({ type: 'simple-enum', enum: ClassificationLevel, default: ClassificationLevel.INTERNAL })
  level: ClassificationLevel;

  @Column({ type: 'simple-enum', enum: ClassificationMethod, default: ClassificationMethod.MANUAL })
  method: ClassificationMethod;

  @Column({ type: 'decimal', precision: 5, scale: 4, default: 1 })
  confidence: number;

  @Column({ type: 'simple-json', default: '{}' })
  evidence: {
    patterns: Array<{ pattern: string; field: string; matches: number }>;
    keywords: string[];
    mlModel: string | null;
    rules: string[];
    reasoning: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  pii: {
    detected: boolean;
    types: Array<{ type: string; field: string; confidence: number; count: number }>;
    handling: string | null;
    maskingRequired: boolean;
    encryptionRequired: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  compliance: {
    regulations: string[];
    retentionDays: number | null;
    allowedPurposes: string[];
    restrictions: string[];
    crossBorderTransfer: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  review: {
    requiresReview: boolean;
    reviewedBy: string | null;
    reviewedAt: string | null;
    approved: boolean;
    notes: string | null;
  };

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}