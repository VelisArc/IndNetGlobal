import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('per_diem_rates')
@Index(['organizationId'])
@Index(['organizationId', 'location'])
export class PerDiemRate {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'location', length: 100 })
  location!: string;

  @Column({ name: 'country', length: 100 })
  country!: string;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  dailyAmount!: number;

  @Column({ name: 'effective_from', type: Date })
  effectiveFrom!: string;

  @Column({ name: 'effective_to', type: Date, nullable: true })
  effectiveTo!: string | null;

  @Column({ name: 'is_active', default: true })
  isActive!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
