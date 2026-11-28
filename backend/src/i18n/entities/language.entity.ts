import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { TranslationEntity } from './translation.entity';
import { LocalePreferenceEntity } from './locale-preference.entity';

@Entity('languages')
@Index(['code'], { unique: true })
@Index(['is_active', 'is_rtl'])
export class LanguageEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 10, unique: true })
  code: string; // ISO 639-1 or 639-3 code (e.g., 'en', 'hi', 'zh-CN')

  @Column({ length: 100 })
  name: string; // English name

  @Column({ length: 100 })
  native_name: string; // Name in the language itself

  @Column({ default: false })
  is_rtl: boolean;

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: 0 })
  display_order: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    region?: string;
    script?: string;
    fallback_language?: string;
    plural_rules?: string;
    date_format?: string;
    time_format?: string;
    number_format?: string;
    currency_code?: string;
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => TranslationEntity, (t) => t.language)
  translations: TranslationEntity[];

  @OneToMany(() => LocalePreferenceEntity, (lp) => lp.language)
  locale_preferences: LocalePreferenceEntity[];
}