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
import { Translation } from './translation.entity';

export enum LocalizationProjectStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ARCHIVED = 'archived',
  COMPLETED = 'completed',
}

export enum LocalizationProjectType {
  APPLICATION = 'application',
  WEBSITE = 'website',
  MOBILE = 'mobile',
  DOCUMENTATION = 'documentation',
  EMAIL = 'email',
  LEGAL = 'legal',
  MARKETING = 'marketing',
  SUPPORT = 'support',
  CUSTOM = 'custom',
}

@Entity('localization_projects')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'base_locale_id'])
@Index(['organization_id', 'target_locale_id'])
@Index(['key', 'organization_id'], { unique: true })
export class LocalizationProject {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  key: string; // e.g., 'web-app', 'mobile-ios', 'email-templates'

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: LocalizationProjectType,
    default: LocalizationProjectType.APPLICATION,
  })
  type: LocalizationProjectType;

  @Column({
    type: 'enum',
    enum: LocalizationProjectStatus,
    default: LocalizationProjectStatus.ACTIVE,
  })
  status: LocalizationProjectStatus;

  @Column()
  base_locale_id: string;

  @ManyToOne(() => Locale)
  @JoinColumn({ name: 'base_locale_id' })
  base_locale: Locale;

  @Column()
  target_locale_id: string;

  @ManyToOne(() => Locale)
  @JoinColumn({ name: 'target_locale_id' })
  target_locale: Locale;

  @Column({ type: 'uuid', nullable: true })
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column('simple-json', { nullable: true })
  team_member_ids: string[]; // Collaborators

  @Column('simple-json', { nullable: true })
  file_formats: string[]; // Supported export formats: 'json', 'po', 'xliff', 'csv', 'yaml', 'android', 'ios', 'arb'

  @Column('simple-json', { nullable: true })
  import_config: {
    source_path?: string;
    file_pattern?: string;
    encoding?: string;
    key_extraction?: 'json_path' | 'nested_object' | 'custom';
    custom_extractor?: string;
  };

  @Column('simple-json', { nullable: true })
  export_config: {
    output_path?: string;
    file_naming?: 'locale_code' | 'key' | 'custom';
    custom_naming?: string;
    include_metadata?: boolean;
    include_comments?: boolean;
    pretty_print?: boolean;
  };

  @Column('simple-json', { nullable: true })
  workflow_config: {
    auto_assign?: boolean;
    require_review?: boolean;
    min_reviewers?: number;
    auto_approve_machine?: boolean;
    machine_threshold?: number;
    notification_channels?: string[];
  };

  @Column('simple-json', { nullable: true })
  quality_config: {
    enable_glossary?: boolean;
    glossary_project_id?: string;
    enable_tm?: boolean; // Translation Memory
    tm_project_id?: string;
    min_quality_score?: number;
    forbidden_terms?: string[];
    required_terms?: string[];
  };

  @Column('simple-json', { nullable: true })
  integration_config: {
    github_repo?: string;
    github_branch?: string;
    github_path?: string;
    gitlab_repo?: string;
    gitlab_branch?: string;
    gitlab_path?: string;
    bitbucket_repo?: string;
    webhook_url?: string;
    webhook_secret?: string;
    sync_schedule?: string; // Cron expression
  };

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  completion_percentage: number; // 0-100

  @Column({ type: 'int', default: 0 })
  total_keys: number;

  @Column({ type: 'int', default: 0 })
  translated_keys: number;

  @Column({ type: 'int', default: 0 })
  approved_keys: number;

  @Column({ type: 'int', default: 0 })
  pending_review_keys: number;

  @Column({ type: 'int', default: 0 })
  needs_update_keys: number;

  @Column({ nullable: true })
  last_sync_at: Date;

  @Column({ nullable: true })
  last_export_at: Date;

  @Column({ nullable: true })
  deadline: Date;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => TranslationKey, (k) => k.project)
  translation_keys: TranslationKey[];

  @OneToMany(() => Translation, (t) => t.project)
  translations: Translation[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
