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

@Entity('number_formats')
@Index(['localeCode', 'type'], { unique: true })
@Index(['localeCode', 'isDefault'])
export class NumberFormat {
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

  @Column('varchar', { length: 10 })
  groupSeparator: string;

  @Column('varchar', { length: 10 })
  decimalSeparator: string;

  @Column('varchar', { length: 10, nullable: true })
  percentSymbol: string;

  @Column('varchar', { length: 10, nullable: true })
  perMilleSymbol: string;

  @Column('varchar', { length: 10, nullable: true })
  infinitySymbol: string;

  @Column('varchar', { length: 10, nullable: true })
  nanSymbol: string;

  @Column('int', { default: 3 })
  groupSize: number;

  @Column('int', { default: 2 })
  decimalPlaces: number;

  @Column('int', { default: 0 })
  minDecimalPlaces: number;

  @Column('int', { default: 6 })
  maxDecimalPlaces: number;

  @Column('boolean', { default: true })
  useGrouping: boolean;

  @Column('varchar', { length: 20, nullable: true })
  positivePrefix: string;

  @Column('varchar', { length: 20, nullable: true })
  positiveSuffix: string;

  @Column('varchar', { length: 20, nullable: true })
  negativePrefix: string;

  @Column('varchar', { length: 20, nullable: true })
  negativeSuffix: string;

  @Column('jsonb', { nullable: true })
  compactNotation: CompactNotation;

  @Column('jsonb', { nullable: true })
  scientificNotation: ScientificNotation;

  @Column('jsonb', { nullable: true })
  customPatterns: Record<string, string>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface CompactNotation {
  enabled: boolean;
  thresholds: number[];
  suffixes: string[];
  short: boolean;
}

export interface ScientificNotation {
  enabled: boolean;
  minExponent: number;
  maxExponent: number;
  mantissaDigits: number;
}
