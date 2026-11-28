import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { LanguageEntity } from './language.entity';

@Entity('locale_preferences')
@Index(['organization_id', 'user_id'])
@Unique(['organization_id', 'user_id'])
export class LocalePreferenceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string; // Null = organization default

  @Column({ type: 'uuid' })
  language_id: string;

  @ManyToOne(() => LanguageEntity, (l) => l.locale_preferences)
  @JoinColumn({ name: 'language_id' })
  language: LanguageEntity;

  @Column({ type: 'jsonb', nullable: true })
  formatting_preferences: {
    date_format?: string;
    time_format?: '12h' | '24h';
    first_day_of_week?: 0 | 1 | 6; // Sunday, Monday, Saturday
    number_format?: {
      decimal_separator?: string;
      thousands_separator?: string;
      decimal_places?: number;
    };
    currency?: {
      code?: string;
      symbol_position?: 'prefix' | 'suffix';
      decimal_places?: number;
    };
  };

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}