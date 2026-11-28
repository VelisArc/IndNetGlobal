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

@Entity('date_time_formats')
@Index(['localeCode', 'type'], { unique: true })
@Index(['localeCode', 'isDefault'])
export class DateTimeFormat {
  @PrimaryColumn('uuid')
  id: string;

  @Column('varchar', { length: 10 })
  localeCode: string;

  @ManyToOne(() => Locale)
  @JoinColumn({ name: 'localeCode' })
  locale: Locale;

  @Column('varchar', { length: 50 })
  type: string;

  @Column('varchar', { length: 100 })
  name: string;

  @Column('boolean', { default: false })
  isDefault: boolean;

  @Column('varchar', { length: 100 })
  shortDate: string;

  @Column('varchar', { length: 100 })
  mediumDate: string;

  @Column('varchar', { length: 100 })
  longDate: string;

  @Column('varchar', { length: 100 })
  fullDate: string;

  @Column('varchar', { length: 100 })
  shortTime: string;

  @Column('varchar', { length: 100 })
  mediumTime: string;

  @Column('varchar', { length: 100 })
  longTime: string;

  @Column('varchar', { length: 100 })
  shortDateTime: string;

  @Column('varchar', { length: 100 })
  mediumDateTime: string;

  @Column('varchar', { length: 100 })
  longDateTime: string;

  @Column('varchar', { length: 100 })
  fullDateTime: string;

  @Column('varchar', { length: 100, nullable: true })
  relativeTime: string;

  @Column('varchar', { length: 50 })
  firstDayOfWeek: string;

  @Column('jsonb', { nullable: true })
  weekendDays: number[];

  @Column('jsonb', { nullable: true })
  eraNames: EraNames;

  @Column('jsonb', { nullable: true })
  monthNames: MonthNames;

  @Column('jsonb', { nullable: true })
  dayNames: DayNames;

  @Column('jsonb', { nullable: true })
  timeZoneNames: TimeZoneNames;

  @Column('jsonb', { nullable: true })
  customPatterns: Record<string, string>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface EraNames {
  eras: string[];
  eraAbbr: string[];
  eraNarrow: string[];
}

export interface MonthNames {
  months: string[];
  monthsShort: string[];
  monthsNarrow: string[];
  standaloneMonths: string[];
  standaloneMonthsShort: string[];
  standaloneMonthsNarrow: string[];
}

export interface DayNames {
  days: string[];
  daysShort: string[];
  daysNarrow: string[];
  standaloneDays: string[];
  standaloneDaysShort: string[];
  standaloneDaysNarrow: string[];
}

export interface TimeZoneNames {
  zones: Record<string, string>;
  zonesShort: Record<string, string>;
  metazones: Record<string, string>;
  metazonesShort: Record<string, string>;
}
