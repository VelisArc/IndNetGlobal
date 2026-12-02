import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum FxRateSource {
  ECB = 'ecb',
  RBI = 'rbi',
  MANUAL = 'manual',
  OPENEXCHANGE = 'openexchange',
}

@Entity('fx_rates')
@Index(['organization_id', 'base_currency', 'target_currency', 'effective_date'])
@Index(['organization_id', 'effective_date'])
export class FxRate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 3 })
  base_currency: string;

  @Column({ type: 'varchar', length: 3 })
  target_currency: string;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  rate: number;

  @Column({ type: 'varchar', length: 20 })
  source: string;

  @Column({ type: Date })
  effective_date: Date;

  @Column({ type: Date, nullable: true })
  fetched_at: Date;

  @Column({ type: 'uuid', nullable: true })
  fetched_by: string;

  @Column({ type: 'text', nullable: true })
  raw_response: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
