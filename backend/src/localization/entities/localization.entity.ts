import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum LocaleStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
  DEPRECATED = 'deprecated',
}

export enum TranslationStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  REVIEW = 'review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  PUBLISHED = 'published',
}

export enum TranslationSource {
  MANUAL = 'manual',
  MACHINE = 'machine',
  IMPORTED = 'imported',
  COMMUNITY = 'community',
  TM = 'translation_memory',
  MT = 'machine_translation',
}

export enum ContentType {
  UI_STRING = 'ui_string',
  EMAIL_TEMPLATE = 'email_template',
  SMS_TEMPLATE = 'sms_template',
  PUSH_TEMPLATE = 'push_template',
  DOCUMENT = 'document',
  HELP_ARTICLE = 'help_article',
  LEGAL = 'legal',
  MARKETING = 'marketing',
  PRODUCT = 'product',
  ERROR_MESSAGE = 'error_message',
  VALIDATION = 'validation',
  DATE_FORMAT = 'date_format',
  NUMBER_FORMAT = 'number_format',
  CURRENCY_FORMAT = 'currency_format',
  CUSTOM = 'custom',
}

export enum PluralCategory {
  ZERO = 'zero',
  ONE = 'one',
  TWO = 'two',
  FEW = 'few',
  MANY = 'many',
  OTHER = 'other',
}

export enum ProjectStatus {
  PLANNING = 'planning',
  IN_PROGRESS = 'in_progress',
  REVIEW = 'review',
  COMPLETED = 'completed',
  ON_HOLD = 'on_hold',
  CANCELLED = 'cancelled',
}

export enum FileFormat {
  JSON = 'json',
  YAML = 'yaml',
  PO = 'po',
  XLIFF = 'xliff',
  CSV = 'csv',
  XLSX = 'xlsx',
  PROPERTIES = 'properties',
  ARB = 'arb',
  STRINGS = 'strings',
  RESX = 'resx',
  TMX = 'tmx',
}

@Entity('l10n_locales')
@Index(['organization_id', 'code'], { unique: true })
@Index(['organization_id', 'is_default'])
export class Locale {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 10 })
  @Index()
  code: string; // e.g., 'en', 'en-US', 'zh-CN'

  @Column({ type: 'varchar', length: 100 })
  name: string; // e.g., 'English', 'English (US)'

  @Column({ type: 'varchar', length: 100, nullable: true })
  native_name: string; // e.g., 'English', '中文'

  @Column({ type: 'varchar', length: 10, nullable: true })
  @Index()
  parent_code: string; // e.g., 'en' for 'en-US'

  @ManyToOne(() => Locale, { nullable: true })
  @JoinColumn([
    { name: 'organization_id', referencedColumnName: 'organization_id' },
    { name: 'parent_code', referencedColumnName: 'code' },
  ])
  parent: Locale;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: LocaleStatus, default: LocaleStatus.ACTIVE })
  status: LocaleStatus;

  @Column({ type: 'boolean', default: false })
  @Index()
  is_default: boolean;

  @Column({ type: 'boolean', default: false })
  is_rtl: boolean;

  @Column({ type: 'jsonb', nullable: true })
  date_format: {
    short: string;
    medium: string;
    long: string;
    full: string;
    time_short: string;
    time_medium: string;
    time_long: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  number_format: {
    decimal_separator: string;
    grouping_separator: string;
    decimal_digits: number;
    grouping_size: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  currency_format: {
    symbol: string;
    position: 'before' | 'after';
    spacing: boolean;
    decimal_digits: number;
    code: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  plural_rules: Record<PluralCategory, string>;

  @Column({ type: 'jsonb', nullable: true })
  calendar: {
    first_day_of_week: number; // 0=Sunday, 1=Monday
    weekend_days: number[];
    era_names: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  units: {
    measurement_system: 'metric' | 'imperial' | 'us_customary';
    temperature_unit: 'celsius' | 'fahrenheit';
    distance_unit: string;
    weight_unit: string;
    volume_unit: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  address_format: string[];

  @Column({ type: 'jsonb', nullable: true })
  name_format: {
    given_first: boolean;
    separator: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  phone_format: {
    country_code: string;
    format: string;
  };

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => Translation, (t) => t.locale)
  translations: Translation[];

  @OneToMany(() => TranslationProject, (p) => p.targetLocale)
  projects: TranslationProject[];
}

@Entity('l10n_translation_keys')
@Index(['organization_id', 'key'], { unique: true })
@Index(['organization_id', 'namespace', 'context'])
export class TranslationKey {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 500 })
  @Index()
  key: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  namespace: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  context: string;

  @Column({ type: 'enum', enum: ContentType, default: ContentType.UI_STRING })
  content_type: ContentType;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  source_text: Record<string, string>; // locale_code -> text

  @Column({ type: 'jsonb', nullable: true })
  placeholders: {
    name: string;
    type: string;
    example: string;
    description?: string;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  constraints: {
    max_length?: number;
    min_length?: number;
    regex?: string;
    forbidden_words?: string[];
    glossary_terms?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  context_info: {
    screenshots: string[];
    related_keys: string[];
    notes: string;
  };

  @Column({ type: 'boolean', default: true })
  is_translatable: boolean;

  @Column({ type: 'boolean', default: false })
  is_plural: boolean;

  @Column({ type: 'jsonb', nullable: true })
  plural_forms: Record<PluralCategory, string>;

  @Column({ type: 'int', default: 0 })
  priority: number; // Higher = more important

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => Translation, (t) => t.translationKey)
  translations: Translation[];

  @OneToMany(() => TranslationMemory, (tm) => tm.translationKey)
  memoryEntries: TranslationMemory[];
}

@Entity('l10n_translations')
@Index(['translation_key_id', 'locale_id'], { unique: true })
@Index(['organization_id', 'locale_id', 'status'])
@Index(['organization_id', 'translator_id', 'status'])
export class Translation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  translation_key_id: string;

  @ManyToOne(() => TranslationKey, (k) => k.translations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'translation_key_id' })
  translationKey: TranslationKey;

  @Column({ type: 'uuid' })
  @Index()
  locale_id: string;

  @ManyToOne(() => Locale, (l) => l.translations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'locale_id' })
  locale: Locale;

  @Column({ type: 'text' })
  text: string;

  @Column({ type: 'jsonb', nullable: true })
  plural_forms: Record<PluralCategory, string>;

  @Column({ type: 'enum', enum: TranslationStatus, default: TranslationStatus.PENDING })
  status: TranslationStatus;

  @Column({ type: 'enum', enum: TranslationSource, default: TranslationSource.MANUAL })
  source: TranslationSource;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  quality_score: number;

  @Column({ type: 'jsonb', nullable: true })
  quality_checks: {
    check: string;
    passed: boolean;
    details?: string;
  }[];

  @Column({ type: 'uuid', nullable: true })
  @Index()
  translator_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'translator_id' })
  translator: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  reviewer_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewer_id' })
  reviewer: User;

  @Column({ type: 'timestamp', nullable: true })
  reviewed_at: Date;

  @Column({ type: 'text', nullable: true })
  review_comments: string;

  @Column({ type: 'jsonb', nullable: true })
  alternatives: {
    text: string;
    source: TranslationSource;
    quality_score: number;
    voted_by: string[];
  }[];

  @Column({ type: 'int', default: 0 })
  version: number;

  @Column({ type: 'uuid', nullable: true })
  previous_version_id: string;

  @ManyToOne(() => Translation, { nullable: true })
  @JoinColumn({ name: 'previous_version_id' })
  previousVersion: Translation;

  @Column({ type: 'jsonb', nullable: true })
  context_data: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('l10n_translation_memory')
@Index(['organization_id', 'source_locale_id', 'target_locale_id'])
@Index(['organization_id', 'source_hash'])
export class TranslationMemory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  translation_key_id: string;

  @ManyToOne(() => TranslationKey, (k) => k.memoryEntries, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'translation_key_id' })
  translationKey: TranslationKey;

  @Column({ type: 'uuid' })
  @Index()
  source_locale_id: string;

  @ManyToOne(() => Locale, { nullable: true })
  @JoinColumn({ name: 'source_locale_id' })
  sourceLocale: Locale;

  @Column({ type: 'uuid' })
  @Index()
  target_locale_id: string;

  @ManyToOne(() => Locale, { nullable: true })
  @JoinColumn({ name: 'target_locale_id' })
  targetLocale: Locale;

  @Column({ type: 'text' })
  source_text: string;

  @Column({ type: 'text' })
  target_text: string;

  @Column({ type: 'varchar', length: 64 })
  @Index()
  source_hash: string;

  @Column({ type: 'jsonb', nullable: true })
  context: Record<string, any>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  similarity: number;

  @Column({ type: 'enum', enum: TranslationSource, default: TranslationSource.MANUAL })
  source: TranslationSource;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'int', default: 0 })
  usage_count: number;

  @Column({ type: 'timestamp', nullable: true })
  last_used_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('l10n_glossaries')
@Index(['organization_id', 'name'], { unique: true })
export class Glossary {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid' })
  @Index()
  source_locale_id: string;

  @ManyToOne(() => Locale, { nullable: true })
  @JoinColumn({ name: 'source_locale_id' })
  sourceLocale: Locale;

  @Column({ type: 'jsonb', nullable: true })
  target_locale_ids: string[];

  @Column({ type: 'boolean', default: false })
  is_case_sensitive: boolean;

  @Column({ type: 'boolean', default: true })
  is_translatable: boolean;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => GlossaryEntry, (e) => e.glossary)
  entries: GlossaryEntry[];
}

@Entity('l10n_glossary_entries')
@Index(['glossary_id', 'source_term'], { unique: true })
export class GlossaryEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  glossary_id: string;

  @ManyToOne(() => Glossary, (g) => g.entries, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'glossary_id' })
  glossary: Glossary;

  @Column({ type: 'varchar', length: 200 })
  source_term: string;

  @Column({ type: 'text', nullable: true })
  source_definition: string;

  @Column({ type: 'jsonb' })
  translations: Record<string, {
    term: string;
    definition?: string;
    notes?: string;
    status: TranslationStatus;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    part_of_speech?: string;
    gender?: string;
    domain?: string;
    register?: string;
    usage_notes?: string;
    synonyms?: string[];
    antonyms?: string[];
  };

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('l10n_translation_projects')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'source_locale_id', 'target_locale_id'])
export class TranslationProject {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid' })
  @Index()
  source_locale_id: string;

  @ManyToOne(() => Locale, { nullable: true })
  @JoinColumn({ name: 'source_locale_id' })
  sourceLocale: Locale;

  @Column({ type: 'uuid' })
  @Index()
  target_locale_id: string;

  @ManyToOne(() => Locale, (l) => l.projects, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'target_locale_id' })
  targetLocale: Locale;

  @Column({ type: 'enum', enum: ProjectStatus, default: ProjectStatus.PLANNING })
  status: ProjectStatus;

  @Column({ type: 'jsonb', nullable: true })
  scope: {
    namespaces: string[];
    contexts: string[];
    content_types: ContentType[];
    key_patterns: string[];
    excluded_keys: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  workflow: {
    steps: {
      name: string;
      type: 'translation' | 'review' | 'proofreading' | 'qa' | 'approval';
      assignee_type: 'user' | 'role' | 'group' | 'vendor';
      assignee_value: string;
      due_days: number;
    }[];
    auto_advance: boolean;
    require_approval: boolean;
  };

  @Column({ type: 'date', nullable: true })
  start_date: Date;

  @Column({ type: 'date', nullable: true })
  due_date: Date;

  @Column({ type: 'date', nullable: true })
  completed_date: Date;

  @Column({ type: 'jsonb', nullable: true })
  progress: {
    total_keys: number;
    translated: number;
    reviewed: number;
    approved: number;
    percentage: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  assignments: {
    user_id: string;
    role: string;
    keys_assigned: number;
    completed: number;
  }[];

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  project_manager_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'project_manager_id' })
  projectManager: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('l10n_translation_tasks')
@Index(['project_id', 'status'])
@Index(['assignee_id', 'status'])
export class TranslationTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  project_id: string;

  @ManyToOne(() => TranslationProject, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project: TranslationProject;

  @Column({ type: 'uuid' })
  @Index()
  translation_key_id: string;

  @ManyToOne(() => TranslationKey, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'translation_key_id' })
  translationKey: TranslationKey;

  @Column({ type: 'uuid' })
  @Index()
  assignee_id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'assignee_id' })
  assignee: User;

  @Column({ type: 'enum', enum: ['pending', 'in_progress', 'completed', 'review', 'approved', 'rejected'], default: 'pending' })
  status: string;

  @Column({ type: 'enum', enum: ['translation', 'review', 'proofreading', 'qa', 'approval'] })
  task_type: string;

  @Column({ type: 'date', nullable: true })
  due_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  output: {
    translation_id?: string;
    text: string;
    notes?: string;
  };

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('l10n_localization_files')
@Index(['organization_id', 'locale_id', 'namespace', 'format'])
export class LocalizationFile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  locale_id: string;

  @ManyToOne(() => Locale, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'locale_id' })
  locale: Locale;

  @Column({ type: 'varchar', length: 100 })
  namespace: string;

  @Column({ type: 'enum', enum: FileFormat })
  format: FileFormat;

  @Column({ type: 'text' })
  file_path: string;

  @Column({ type: 'bigint' })
  file_size_bytes: number;

  @Column({ type: 'varchar', length: 64 })
  content_hash: string;

  @Column({ type: 'int', default: 0 })
  key_count: number;

  @Column({ type: 'int', default: 0 })
  translated_count: number;

  @Column({ type: 'enum', enum: ['imported', 'exported', 'synced', 'error'], default: 'imported' })
  status: string;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'timestamp', nullable: true })
  synced_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  uploaded_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'uploaded_by_id' })
  uploadedBy: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('l10n_machine_translation')
@Index(['organization_id', 'status'])
export class MachineTranslationJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  project_id: string;

  @ManyToOne(() => TranslationProject, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project: TranslationProject;

  @Column({ type: 'uuid' })
  @Index()
  source_locale_id: string;

  @ManyToOne(() => Locale, { nullable: true })
  @JoinColumn({ name: 'source_locale_id' })
  sourceLocale: Locale;

  @Column({ type: 'uuid' })
  @Index()
  target_locale_id: string;

  @ManyToOne(() => Locale, { nullable: true })
  @JoinColumn({ name: 'target_locale_id' })
  targetLocale: Locale;

  @Column({ type: 'varchar', length: 100 })
  engine: string; // 'google', 'azure', 'aws', 'deepl', 'custom'

  @Column({ type: 'jsonb', nullable: true })
  engine_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  scope: {
    namespaces: string[];
    key_patterns: string[];
  };

  @Column({ type: 'enum', enum: ['pending', 'running', 'completed', 'failed'], default: 'pending' })
  status: string;

  @Column({ type: 'int', default: 0 })
  total_keys: number;

  @Column({ type: 'int', default: 0 })
  processed_keys: number;

  @Column({ type: 'int', default: 0 })
  failed_keys: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('l10n_quality_rules')
@Index(['organization_id', 'locale_id'])
export class QualityRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['placeholder', 'length', 'regex', 'glossary', 'consistency', 'formatting', 'custom'], default: 'custom' })
  type: string;

  @Column({ type: 'jsonb' })
  configuration: Record<string, any>;

  @Column({ type: 'enum', enum: ['error', 'warning', 'info'], default: 'warning' })
  severity: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  locale_id: string;

  @ManyToOne(() => Locale, { nullable: true })
  @JoinColumn({ name: 'locale_id' })
  locale: Locale;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('l10n_analytics')
@Index(['organization_id', 'date'])
@Index(['organization_id', 'locale_id', 'date'])
export class LocalizationAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  locale_id: string;

  @ManyToOne(() => Locale, { nullable: true })
  @JoinColumn({ name: 'locale_id' })
  locale: Locale;

  @Column({ type: 'date' })
  @Index()
  date: Date;

  @Column({ type: 'int', default: 0 })
  total_keys: number;

  @Column({ type: 'int', default: 0 })
  translated_keys: number;

  @Column({ type: 'int', default: 0 })
  reviewed_keys: number;

  @Column({ type: 'int', default: 0 })
  approved_keys: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  translation_coverage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  review_coverage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  approval_rate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  avg_quality_score: number;

  @Column({ type: 'int', default: 0 })
  machine_translated: number;

  @Column({ type: 'int', default: 0 })
  human_translated: number;

  @Column({ type: 'int', default: 0 })
  new_keys: number;

  @Column({ type: 'int', default: 0 })
  updated_keys: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  translation_velocity: number; // keys per day

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;
}
