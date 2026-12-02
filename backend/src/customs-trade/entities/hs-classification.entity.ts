import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('customs_hs_classifications')
@Index(['organizationId'])
@Index(['organizationId', 'hsCode'], { unique: true })
export class HsClassification {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'hs_code', length: 20 })
  hsCode!: string;

  @Column({ type: 'text' })
  description!: string;

  @Column({ length: 100, nullable: true })
  category?: string | null;

  @Column('decimal', { name: 'duty_rate_pct', precision: 6, scale: 2, default: 0 })
  dutyRatePct!: number;

  @Column('decimal', { name: 'tax_rate_pct', precision: 6, scale: 2, default: 0 })
  taxRatePct!: number;

  @Column('decimal', { name: 'cess_rate_pct', precision: 6, scale: 2, default: 0 })
  cessRatePct!: number;

  @Column('decimal', { name: 'anti_dumping_rate_pct', precision: 6, scale: 2, default: 0 })
  antiDumpingRatePct!: number;

  @Column({ default: false })
  restricted!: boolean;

  @Column({ name: 'license_required', default: false })
  licenseRequired!: boolean;

  @Column({ default: true })
  active!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
