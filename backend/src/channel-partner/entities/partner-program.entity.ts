import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ProgramStatus = {
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  ARCHIVED: 'archived',
} as const;
export type ProgramStatus = (typeof ProgramStatus)[keyof typeof ProgramStatus];

export const ProgramTier = {
  BRONZE: 'bronze',
  SILVER: 'silver',
  GOLD: 'gold',
  PLATINUM: 'platinum',
  DIAMOND: 'diamond',
} as const;
export type ProgramTier = (typeof ProgramTier)[keyof typeof ProgramTier];

@Entity('partner_programs')
@Index(['organizationId'])
export class PartnerProgram {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ length: 500, nullable: true })
  description?: string;

  @Column({ type: 'varchar', length: 20 })
  tier!: ProgramTier;

  @Column({ type: 'decimal', precision: 5, scale: 4 })
  commissionRate!: number;

  @Column({ name: 'min_annual_revenue', type: 'decimal', precision: 14, scale: 2, default: 0 })
  minAnnualRevenue!: number;

  @Column({ name: 'min_deal_count', type: 'int', default: 0 })
  minDealCount!: number;

  @Column({ name: 'discount_allowed', type: 'decimal', precision: 5, scale: 4, default: 0 })
  discountAllowed!: number;

  @Column({ name: 'benefits', type: 'jsonb', default: '{}' })
  benefits?: Record<string, any>;

  @Column({ name: 'requirements', type: 'jsonb', default: '{}' })
  requirements?: Record<string, any>;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: ProgramStatus;

  @Column({ name: 'effective_from', type: Date })
  effectiveFrom!: Date;

  @Column({ name: 'effective_to', type: Date, nullable: true })
  effectiveTo?: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
