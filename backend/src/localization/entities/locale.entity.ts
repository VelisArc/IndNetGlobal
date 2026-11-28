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

export enum LocaleStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
  DEPRECATED = 'deprecated',
}

export enum LocaleType {
  LANGUAGE = 'language',
  REGION = 'region',
  CURRENCY = 'currency',
  TIMEZONE = 'timezone',
  MEASUREMENT = 'measurement',
}

export enum TextDirection {
  LTR = 'ltr',
  RTL = 'rtl',
}

export interface PluralRules extends Record<string, any> {
  rule?: (count: number) => string;
  categories?: Record<string, string>;
}

export interface CalendarConfig {
  type: string;
  firstDayOfWeek?: number;
  weekendDays?: number[];
}

export interface NumberingSystemConfig {
  type: string;
  digits: string[];
}

@Entity('locales')
@Index(['organization_id', 'code'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['is_default'])
export class Locale {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 10 })
  code: string; // e.g., 'en', 'en-US', 'zh-CN'

  @Column({ length: 100 })
  name: string; // e.g., 'English', 'English (United States)'

  @Column({ length: 100, nullable: true })
  native_name: string; // e.g., 'English', '中文 (简体)'

  @Column({
    type: 'enum',
    enum: LocaleType,
    default: LocaleType.LANGUAGE,
  })
  type: LocaleType;

  @Column({
    type: 'enum',
    enum: LocaleStatus,
    default: LocaleStatus.ACTIVE,
  })
  status: LocaleStatus;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'boolean', default: false })
  is_rtl: boolean; // Right-to-left

  @Column({ length: 50, nullable: true })
  region_code: string; // e.g., 'US', 'CN', 'GB'

  @Column({ length: 50, nullable: true })
  currency_code: string; // e.g., 'USD', 'CNY', 'EUR'

  @Column({ length: 50, nullable: true })
  timezone: string; // e.g., 'America/New_York', 'Asia/Shanghai'

  @Column({ length: 20, nullable: true })
  date_format: string; // e.g., 'MM/DD/YYYY', 'YYYY-MM-DD'

  @Column({ length: 20, nullable: true })
  time_format: string; // e.g., 'h:mm A', 'HH:mm'

  @Column({ length: 20, nullable: true })
  datetime_format: string; // e.g., 'MM/DD/YYYY h:mm A', 'YYYY-MM-DD HH:mm'

  @Column({ length: 10, nullable: true })
  number_format: string; // e.g., '1,234.56', '1.234,56'

  @Column({ length: 10, nullable: true })
  decimal_separator: string; // e.g., '.', ','

  @Column({ length: 10, nullable: true })
  thousand_separator: string; // e.g., ',', '.', ' '

  @Column({ length: 10, nullable: true })
  currency_format: string; // e.g., '$#,##0.00', '#,##0.00 €'

  @Column({ length: 50, nullable: true })
  calendar_system: string; // e.g., 'gregorian', 'persian', 'chinese'

  @Column({ length: 50, nullable: true })
  first_day_of_week: string; // e.g., 'sunday', 'monday'

  @Column('simple-json', { nullable: true })
  plural_rules: Record<string, any>; // CLDR plural rules

  @Column('simple-json', { nullable: true })
  parent_locale_ids: string[]; // Fallback chain

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => Translation, (t) => t.locale)
  translations: Translation[];

  @OneToMany(() => LocalizationProject, (p) => p.base_locale)
  base_projects: LocalizationProject[];

  @OneToMany(() => LocalizationProject, (p) => p.target_locale)
  target_projects: LocalizationProject[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
