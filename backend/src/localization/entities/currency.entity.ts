import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { CurrencyRate } from './currency-rate.entity';

export enum CurrencyType {
  FIAT = 'fiat',
  CRYPTO = 'crypto',
  COMMODITY = 'commodity',
  CUSTOM = 'custom',
}

@Entity('currencies')
@Index(['code'], { unique: true })
@Index(['isActive', 'isDefault'])
@Index(['type'])
export class Currency {
  @PrimaryColumn('varchar', { length: 10 })
  code: string;

  @Column('varchar', { length: 100 })
  name: string;

  @Column('varchar', { length: 100 })
  nativeName: string;

  @Column('varchar', { length: 10, nullable: true })
  symbol: string;

  @Column('varchar', { length: 10, nullable: true })
  nativeSymbol: string;

  @Column({ type: 'enum', enum: CurrencyType, default: CurrencyType.FIAT })
  type: CurrencyType;

  @Column('int', { default: 2 })
  decimals: number;

  @Column('int', { default: 0 })
  roundingIncrement: number;

  @Column('boolean', { default: true })
  isActive: boolean;

  @Column('boolean', { default: false })
  isDefault: boolean;

  @Column('boolean', { default: false })
  isBase: boolean;

  @Column('varchar', { length: 100, nullable: true })
  country: string;

  @Column('varchar', { length: 10, nullable: true })
  countryCode: string;

  @Column('jsonb', { nullable: true })
  minorUnits: MinorUnit[];

  @Column('jsonb', { nullable: true })
  formatting: CurrencyFormatting;

  @Column('jsonb', { nullable: true })
  exchangeRateConfig: ExchangeRateConfig;

  @Column('int', { default: 0 })
  priority: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => CurrencyRate, r => r.fromCurrency)
  fromRates: CurrencyRate[];

  @OneToMany(() => CurrencyRate, r => r.toCurrency)
  toRates: CurrencyRate[];
}

export interface MinorUnit {
  code: string;
  name: string;
  symbol: string;
  value: number;
}

export interface CurrencyFormatting {
  pattern: string;
  negativePattern: string;
  groupSeparator: string;
  decimalSeparator: string;
  groupSize?: number;
  currencySpacing: CurrencySpacing;
  symbolPosition: 'before' | 'after';
  spaceBetween: boolean;
}

export interface CurrencySpacing {
  currencySymbol: string;
  symbolCurrency: string;
}

export interface ExchangeRateConfig {
  provider: string;
  updateFrequency: number;
  sources: string[];
  fallbackRate?: number;
  spread?: number;
  commission?: number;
}
