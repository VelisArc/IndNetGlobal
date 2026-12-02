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
import { RiskRadarRisk } from './risk.entity';
import { RiskSeverityBand } from './risk-enums';

export enum IndicatorKind {
  QUANTITATIVE = 'quantitative',
  QUALITATIVE = 'qualitative',
  BINARY = 'binary',
  TRIGGER = 'trigger',
  COMPOSITE = 'composite',
}

export enum IndicatorDirection {
  HIGHER_IS_WORSE = 'higher_is_worse',
  LOWER_IS_WORSE = 'lower_is_worse',
  TARGET_RANGE = 'target_range',
}

export enum IndicatorSourceType {
  FINANCIAL_STATEMENT = 'financial_statement',
  TRANSACTIONAL = 'transactional',
  EVENT_STREAM = 'event_stream',
  SURVEY = 'survey',
  EXTERNAL_FEED = 'external_feed',
  MANUAL = 'manual',
  DERIVED = 'derived',
}

export interface IndicatorThreshold {
  /** Reading at or beyond which the indicator contributes nothing (or worst). */
  worst?: number;
  /** Reading at or better than which the indicator contributes 100. */
  best?: number;
  /** Optional target band for range indicators. */
  targetLow?: number;
  targetHigh?: number;
  /** Weight of this indicator in the composite (relative, normalised 0-1). */
  weight: number;
}

export interface IndicatorReading {
  value: number;
  normalised: number;
  recordedAt: Date;
  source?: string;
  note?: string;
}

export interface IndicatorStatistics {
  count: number;
  mean: number;
  stdDev: number;
  min: number;
  max: number;
  p50: number;
  p90: number;
  p99: number;
}

/**
 * A single measurable signal contributing to a risk's composite score.
 * Indicators are the only place raw external numbers enter the risk model;
 * the risk entity stores derived, auditable aggregates.
 */
@Entity('risk_radar_indicators')
@Index(['risk_id', 'code'], { unique: true })
@Index(['organization_id', 'kind'])
export class RiskRadarIndicator {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => RiskRadarRisk, (risk) => risk.indicators, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'risk_id' })
  risk: RiskRadarRisk;

  @Column({ name: 'risk_id', type: 'uuid' })
  risk_id: string;

  @Column({ length: 100 })
  code: string;

  @Column({ length: 255 })
  label: string;

  @Column({ type: 'text', nullable: true })
  definition: string;

  @Column({
    type: 'enum',
    enum: IndicatorKind,
    default: IndicatorKind.QUANTITATIVE,
  })
  kind: IndicatorKind;

  @Column({
    type: 'enum',
    enum: IndicatorDirection,
    default: IndicatorDirection.HIGHER_IS_WORSE,
  })
  direction: IndicatorDirection;

  @Column({
    name: 'source_type',
    type: 'enum',
    enum: IndicatorSourceType,
    default: IndicatorSourceType.MANUAL,
  })
  source_type: IndicatorSourceType;

  @Column({ type: 'varchar', length: 50, nullable: true })
  unit: string;

  @Column({ type: 'jsonb' })
  thresholds: IndicatorThreshold;

  /** Latest normalised reading (0-100, 100 = worst case). */
  @Column({ name: 'current_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  current_score: number;

  @Column({ name: 'previous_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  previous_score: number;

  @Column({
    type: 'enum',
    enum: RiskSeverityBand,
    default: RiskSeverityBand.LOW,
  })
  band: RiskSeverityBand;

  /** Rolling readings, newest last, capped to the retention window. */
  @Column({ type: 'jsonb', nullable: true })
  readings: IndicatorReading[];

  @Column({ type: 'jsonb', nullable: true })
  statistics: IndicatorStatistics;

  @Column({ name: 'last_recorded_at', type: 'timestamptz', nullable: true })
  last_recorded_at: Date;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  is_active: boolean;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}