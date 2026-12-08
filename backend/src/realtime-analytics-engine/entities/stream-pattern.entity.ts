import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { StreamEntity } from './stream.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum PatternType {
  SEQUENCE = 'sequence',
  ABSENCE = 'absence',
  FREQUENCY = 'frequency',
  CORRELATION = 'correlation',
  ANOMALY = 'anomaly',
  TREND = 'trend',
  REGRESSION = 'regression',
  CLUSTERING = 'clustering',
  CLASSIFICATION = 'classification',
  FORECASTING = 'forecasting',
  CUSTOM = 'custom',
}

export enum PatternStatus {
  TRAINING = 'training',
  TRAINED = 'trained',
  DETECTING = 'detecting',
  PAUSED = 'paused',
  FAILED = 'failed',
  DEPRECATED = 'deprecated',
}

@Entity('realtime_stream_patterns')
@Index(['streamId', 'status'])
@Index(['streamId', 'patternType'])
@Index(['organizationId', 'status'])
export class StreamPatternEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  streamId: string;

  @ManyToOne(() => StreamEntity, stream => stream.patterns, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'streamId' })
  stream: StreamEntity;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: PatternType,
    default: PatternType.SEQUENCE,
  })
  patternType: PatternType;

  @Column({
    type: 'enum',
    enum: PatternStatus,
    default: PatternStatus.TRAINING,
  })
  @Index()
  status: PatternStatus;

  @Column({ type: 'jsonb', nullable: true })
  definition: {
    // For sequence patterns
    sequence?: Array<{
      eventType: string;
      condition?: string;
      within?: string;
      optional?: boolean;
      repeat?: { min: number; max: number };
    }>;
    // For absence patterns
    absence?: {
      eventType: string;
      condition?: string;
      within: string;
    };
    // For frequency patterns
    frequency?: {
      eventType: string;
      condition?: string;
      window: string;
      minCount?: number;
      maxCount?: number;
    };
    // For correlation patterns
    correlation?: {
      eventTypeA: string;
      eventTypeB: string;
      conditionA?: string;
      conditionB?: string;
      window: string;
      minCorrelation: number;
    };
    // For anomaly patterns
    anomaly?: {
      method: 'statistical' | 'ml' | 'isolation_forest' | 'lof' | 'custom';
      features: string[];
      window: string;
      sensitivity: number;
      modelConfig?: Record<string, any>;
    };
    // For trend patterns
    trend?: {
      metric: string;
      window: string;
      direction: 'up' | 'down' | 'any';
      minSlope: number;
      minDuration: string;
    };
    // For forecasting
    forecasting?: {
      metric: string;
      horizon: string;
      frequency: string;
      model: 'arima' | 'prophet' | 'lstm' | 'transformer' | 'custom';
      modelConfig: Record<string, any>;
      confidenceLevel: number;
    };
    // For custom patterns
    custom?: {
      code: string;
      language: 'python' | 'javascript' | 'sql';
      dependencies: string[];
      config: Record<string, any>;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  model: {
    version: string;
    trainedAt: Date;
    trainingDataPoints: number;
    trainingDurationMs: number;
    accuracy: number;
    precision: number;
    recall: number;
    f1Score: number;
    auc: number;
    hyperparameters: Record<string, any>;
    featureImportance: Record<string, number>;
    modelArtifact: string; // Reference to stored model
  };

  @Column({ type: 'jsonb', nullable: true })
  detection: {
    enabled: boolean;
    minConfidence: number;
    maxDetectionsPerWindow: number;
    cooldownMs: number;
    aggregationWindow: string;
    outputStream: string;
    sideOutputTag: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    totalDetections: number;
    truePositives: number;
    falsePositives: number;
    trueNegatives: number;
    falseNegatives: number;
    precision: number;
    recall: number;
    f1Score: number;
    avgDetectionLatencyMs: number;
    avgConfidence: number;
    lastDetectionAt: Date | null;
  };

  @Column({ type: 'jsonb', nullable: true })
  recentDetections: Array<{
    detectionId: string;
    timestamp: Date;
    confidence: number;
    matchedEvents: string[];
    context: Record<string, any>;
    alertTriggered: boolean;
  }>;

  @Column({ type: 'timestamp', nullable: true })
  trainedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastRetrainedAt: Date;

  @Column({ type: 'int', default: 0 })
  retrainCount: number;

  @Column({ type: 'jsonb', nullable: true })
  retrainingSchedule: {
    enabled: boolean;
    interval: string;
    triggerCondition: string;
    minDataPoints: number;
    maxModelAge: string;
  };

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}