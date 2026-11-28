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
import { Currency } from './currency.entity';

export enum RateSource {
  CENTRAL_BANK = 'central_bank',
  COMMERCIAL_BANK = 'commercial_bank',
  MARKET = 'market',
  ECB = 'ecb',
  IMF = 'imf',
  WORLD_BANK = 'world_bank',
  CUSTOM = 'custom',
  AGGREGATED = 'aggregated',
}

export enum RateType {
  SPOT = 'spot',
  FORWARD = 'forward',
  OFFICIAL = 'official',
  MARKET = 'market',
  CUSTOM = 'custom',
}

@Entity('currency_rates')
@Index(['fromCurrencyCode', 'toCurrencyCode', 'date'], { unique: true })
@Index(['fromCurrencyCode', 'date'])
@Index(['toCurrencyCode', 'date'])
@Index(['source', 'date'])
export class CurrencyRate {
  @PrimaryColumn('uuid')
  id: string;

  @Column('varchar', { length: 10 })
  fromCurrencyCode: string;

  @ManyToOne(() => Currency, c => c.fromRates)
  @JoinColumn({ name: 'fromCurrencyCode' })
  fromCurrency: Currency;

  @Column('varchar', { length: 10 })
  toCurrencyCode: string;

  @ManyToOne(() => Currency, c => c.toRates)
  @JoinColumn({ name: 'toCurrencyCode' })
  toCurrency: Currency;

  @Column('decimal', { precision: 20, scale: 10 })
  rate: string;

  @Column('decimal', { precision: 20, scale: 10, nullable: true })
  inverseRate: string;

  @Column('date')
  date: Date;

  @Column({ type: 'enum', enum: RateSource })
  source: RateSource;

  @Column({ type: 'enum', enum: RateType, default: RateType.SPOT })
  type: RateType;

  @Column('decimal', { precision: 10, scale: 4, nullable: true })
  spread: string;

  @Column('decimal', { precision: 10, scale: 4, nullable: true })
  commission: string;

  @Column('decimal', { precision: 10, scale: 4, nullable: true })
  volatility: string;

  @Column('decimal', { precision: 10, scale: 4, nullable: true })
  volume: string;

  @Column('boolean', { default: false })
  isOfficial: boolean;

  @Column('boolean', { default: true })
  isActive: boolean;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}