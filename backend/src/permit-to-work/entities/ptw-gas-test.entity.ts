import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PTW_GAS_TYPES = ['O2', 'LEL', 'H2S', 'CO', 'CO2', 'NH3'] as const;
export type PtwGasType = (typeof PTW_GAS_TYPES)[number];

/** One atmospheric reading. Readings go stale after 30 minutes. */
@Entity('pw_gas_tests')
@Check('CHK_pw_gas_type', "gas_type IN ('O2','LEL','H2S','CO','CO2','NH3')")
@Check('CHK_pw_gas_threshold', 'threshold_min <= threshold_max')
@Index('IDX_pw_gas_org_permit', ['organization_id', 'permit_id', 'measured_at'])
@Index('IDX_pw_gas_org_type', ['organization_id', 'gas_type', 'passed'])
export class PtwGasTest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  permit_id: string;

  @Column({ type: 'varchar', length: 8, default: 'O2' })
  gas_type: PtwGasType;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  reading: number;

  @Column({ length: 20, default: '%VOL' })
  units: string;

  @Column({ type: 'timestamptz', nullable: true })
  measured_at: Date | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  tester_id: string | null;

  @Column({ length: 200, default: '' })
  tester_name: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  threshold_min: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  threshold_max: number;

  @Column({ type: 'boolean', default: false })
  passed: boolean;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}