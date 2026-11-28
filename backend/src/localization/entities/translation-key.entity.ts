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
import { Translation } from './translation.entity';
import { LocalizationProject } from './localization-project.entity';

export enum TranslationKeyStatus {
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  OBSOLETE = 'obsolete',
  PENDING_REVIEW = 'pending_review',
}

export enum TranslationKeyType {
  TEXT = 'text',
  PLURAL = 'plural',
  SELECT = 'select',
  SELECTORDINAL = 'selectordinal',
  DATE = 'date',
  TIME = 'time',
  DATETIME = 'datetime',
  NUMBER = 'number',
  CURRENCY = 'currency',
  PERCENT = 'percent',
  CUSTOM = 'custom',
}

@Entity('translation_keys')
@Index(['organization_id', 'project_id'])
@Index(['organization_id', 'key'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'context'])
export class TranslationKey {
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

  @Column({ length: 500 })
  key: string; // Unique key, e.g., 'welcome.message', 'user.profile.name'

  @Column({ type: 'text', nullable: true })
  description: string; // Context for translators

  @Column({ length: 100, nullable: true })
  context: string; // Feature/module context

  @Column({ length: 100, nullable: true })
  namespace: string; // e.g., 'ui', 'email', 'sms', 'api'

  @Column({
    type: 'enum',
    enum: TranslationKeyType,
    default: TranslationKeyType.TEXT,
  })
  key_type: TranslationKeyType;

  @Column({
    type: 'enum',
    enum: TranslationKeyStatus,
    default: TranslationKeyStatus.ACTIVE,
  })
  status: TranslationKeyStatus;

  @Column('simple-json', { nullable: true })
  base_value: {
    value: string;
    locale_id: string;
    locale_code: string;
  };

  @Column('simple-json', { nullable: true })
  placeholders: Array<{
    name: string;
    type: string;
    description?: string;
    example?: string;
    required: boolean;
  }>;

  @Column('simple-json', { nullable: true })
  plural_forms: Record<string, string>; // For plural keys: zero, one, two, few, many, other

  @Column('simple-json', { nullable: true })
  select_options: Record<string, string>; // For select keys

  @Column('simple-json', { nullable: true })
  validation_rules: Array<{
    type: 'max_length' | 'min_length' | 'regex' | 'no_html' | 'custom';
    config: Record<string, any>;
    message: string;
  }>;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  priority: number; // Higher = more important

  @Column({ type: 'boolean', default: false })
  is_icu: boolean; // ICU MessageFormat syntax

  @Column({ nullable: true })
  deprecated_at: Date;

  @Column({ type: 'text', nullable: true })
  deprecation_reason: string;

  @Column({ nullable: true })
  reviewed_at: Date;

  @Column({ nullable: true })
  reviewed_by: string;

  @OneToMany(() => Translation, (t) => t.translation_key)
  translations: Translation[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}