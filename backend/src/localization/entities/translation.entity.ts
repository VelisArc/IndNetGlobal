import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Locale } from './locale.entity';
import { TranslationKey } from './translation-key.entity';
import { LocalizationProject } from './localization-project.entity';

export enum TranslationStatus {
  DRAFT = 'draft',
  PENDING_REVIEW = 'pending_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  NEEDS_UPDATE = 'needs_update', // Base value changed
  MACHINE_TRANSLATED = 'machine_translated',
}

export enum TranslationSource {
  MANUAL = 'manual',
  MACHINE = 'machine',
  IMPORTED = 'imported',
  COMMUNITY = 'community',
  TM = 'translation_memory',
}

export type PluralForms = Record<string, string>;

export interface Placeholder {
  name: string;
  type: string;
  description?: string;
  example?: string;
  required: boolean;
}

export enum TranslationQuality {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  VERIFIED = 'verified',
}

@Entity('translations')
@Index(['organization_id', 'project_id'])
@Index(['organization_id', 'locale_id'])
@Index(['organization_id', 'translation_key_id'])
@Index(['organization_id', 'status'])
@Index(['translation_key_id', 'locale_id'], { unique: true })
export class Translation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  project_id: string;

  @ManyToOne(() => LocalizationProject)
  @JoinColumn({ name: 'project_id' })
  project: LocalizationProject;

  @Column()
  locale_id: string;

  @ManyToOne(() => Locale)
  @JoinColumn({ name: 'locale_id' })
  locale: Locale;

  @Column()
  translation_key_id: string;

  @ManyToOne(() => TranslationKey)
  @JoinColumn({ name: 'translation_key_id' })
  translation_key: TranslationKey;

  @Column({ type: 'text' })
  value: string; // Translated value

  @Column({
    type: 'enum',
    enum: TranslationStatus,
    default: TranslationStatus.DRAFT,
  })
  status: TranslationStatus;

  @Column({
    type: 'enum',
    enum: TranslationQuality,
    default: TranslationQuality.MEDIUM,
  })
  quality: TranslationQuality;

  @Column({ type: 'boolean', default: false })
  is_machine_translated: boolean;

  @Column({ length: 100, nullable: true })
  machine_translation_provider: string; // e.g., 'google', 'deepl', 'azure', 'aws'

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  machine_translation_confidence: number; // 0-100

  @Column({ nullable: true })
  translated_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'translated_by' })
  translator: User;

  @Column({ nullable: true })
  reviewed_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User;

  @Column({ nullable: true })
  reviewed_at: Date;

  @Column({ type: 'text', nullable: true })
  review_notes: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ nullable: true })
  previous_version_id: string;

  @ManyToOne(() => Translation, { nullable: true })
  @JoinColumn({ name: 'previous_version_id' })
  previous_version: Translation;

  @OneToMany(() => Translation, (t) => t.previous_version)
  next_versions: Translation[];

  @Column('simple-json', { nullable: true })
  context_data: Record<string, any>; // Additional context for translation

  @Column('simple-json', { nullable: true })
  validation_results: Array<{
    rule: string;
    passed: boolean;
    message?: string;
    timestamp: Date;
  }>;

  @Column({ type: 'int', default: 0 })
  usage_count: number; // How many times used in production

  @Column({ nullable: true })
  last_used_at: Date;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
