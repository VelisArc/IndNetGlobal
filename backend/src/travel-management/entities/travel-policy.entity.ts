import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export const TravelPolicyCategory = {
  FLIGHT: 'flight',
  HOTEL: 'hotel',
  TRAIN: 'train',
  CAB: 'cab',
  RAIL: 'rail',
  MEAL: 'meal',
  ACCOMMODATION: 'accommodation',
  OTHER: 'other',
} as const;
export type TravelPolicyCategory =
  (typeof TravelPolicyCategory)[keyof typeof TravelPolicyCategory];

export const TravelPolicyLimitPeriod = {
  PER_TRIP: 'per_trip',
  PER_DAY: 'per_day',
  PER_CLAIM: 'per_claim',
} as const;
export type TravelPolicyLimitPeriod =
  (typeof TravelPolicyLimitPeriod)[keyof typeof TravelPolicyLimitPeriod];

@Entity('travel_policies')
@Index(['organizationId'])
@Index(['organizationId', 'category'], { unique: true, where: '"is_active" = true' })
export class TravelPolicy {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'policy_number', length: 60 })
  policyNumber!: string;

  @Column({ name: 'policy_name', length: 200 })
  policyName!: string;

  @Column({
    name: 'category',
    type: 'varchar',
    length: 30,
  })
  category!: TravelPolicyCategory;

  @Column({ type: 'decimal', precision: 14, scale: 2 })
  limitAmount!: number;

  @Column({
    name: 'limit_period',
    type: 'varchar',
    length: 20,
    default: 'per_trip',
  })
  limitPeriod!: TravelPolicyLimitPeriod;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ name: 'requires_receipt', default: true })
  requiresReceipt!: boolean;

  @Column({ name: 'auto_approve_below', type: 'decimal', precision: 14, scale: 2, nullable: true })
  autoApproveBelow!: number | null;

  @Column({ name: 'is_active', default: true })
  isActive!: boolean;

  @Column({ name: 'applicable_routes', type: 'jsonb', nullable: true })
  applicableRoutes!: Record<string, any> | null;

  @Column({ length: 1000, nullable: true })
  notes!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
