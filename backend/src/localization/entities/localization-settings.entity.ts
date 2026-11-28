import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Locale } from './locale.entity';

export enum TranslationMode {
  EXACT = 'exact',
  FUZZY = 'fuzzy',
  MACHINE = 'machine',
  HYBRID = 'hybrid',
}

export enum FallbackStrategy {
  PARENT_LOCALE = 'parent_locale',
  DEFAULT_LOCALE = 'default_locale',
  BASE_LANGUAGE = 'base_language',
  KEY_ONLY = 'key_only',
  NONE = 'none',
}

@Entity('localization_settings')
@Index(['organizationId', 'localeCode'], { unique: true })
@Index(['organizationId', 'isDefault'])
export class LocalizationSettings {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid')
  localeCode: string;

  @ManyToOne(() => Locale)
  @JoinColumn({ name: 'localeCode' })
  locale: Locale;

  @Column('boolean', { default: false })
  isDefault: boolean;

  @Column('boolean', { default: true })
  isEnabled: boolean;

  @Column({ type: 'enum', enum: TranslationMode, default: TranslationMode.HYBRID })
  translationMode: TranslationMode;

  @Column({ type: 'enum', enum: FallbackStrategy, default: FallbackStrategy.PARENT_LOCALE })
  fallbackStrategy: FallbackStrategy;

  @Column('jsonb', { nullable: true })
  fallbackLocales: string[];

  @Column('jsonb', { nullable: true })
  namespacePriorities: string[];

  @Column('boolean', { default: true })
  enablePluralization: boolean;

  @Column('boolean', { default: true })
  enableContext: boolean;

  @Column('boolean', { default: true })
  enablePlaceholders: boolean;

  @Column('boolean', { default: true })
  enableFormatting: boolean;

  @Column('boolean', { default: true })
  enableRTL: boolean;

  @Column('boolean', { default: true })
  enableNumberFormatting: boolean;

  @Column('boolean', { default: true })
  enableDateTimeFormatting: boolean;

  @Column('boolean', { default: true })
  enableCurrencyFormatting: boolean;

  @Column('boolean', { default: false })
  enableMachineTranslation: boolean;

  @Column('jsonb', { nullable: true })
  machineTranslationProviders: MachineTranslationProvider[];

  @Column('decimal', { precision: 3, scale: 2, default: 0.8 })
  machineTranslationConfidenceThreshold: number;

  @Column('boolean', { default: true })
  requireReviewForMachineTranslation: boolean;

  @Column('boolean', { default: false })
  autoApproveHighConfidence: boolean;

  @Column('decimal', { precision: 3, scale: 2, default: 0.95 })
  autoApproveThreshold: number;

  @Column('jsonb', { nullable: true })
  glossary: GlossaryEntry[];

  @Column('jsonb', { nullable: true })
  customRules: CustomRule[];

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface MachineTranslationProvider {
  name: string;
  apiKey: string;
  endpoint: string;
  supportedLanguages: string[];
  priority: number;
  enabled: boolean;
}

export interface GlossaryEntry {
  sourceTerm: string;
  targetTerm: string;
  localeCode: string;
  caseSensitive: boolean;
  matchWholeWord: boolean;
  context?: string;
  domain?: string;
  notes?: string;
}

export interface CustomRule {
  id: string;
  type: 'formatting' | 'translation' | 'validation' | 'naming';
  pattern: string;
  replacement: string;
  condition?: string;
  priority: number;
  enabled: boolean;
}