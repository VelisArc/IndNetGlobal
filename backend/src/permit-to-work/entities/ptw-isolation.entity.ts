import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PTW_ENERGY_TYPES = [
  'electrical',
  'mechanical',
  'hydraulic',
  'pneumatic',
  'thermal',
  'chemical',
  'gravity',
  'radiation',
] as const;
export type PtwEnergyType = (typeof PTW_ENERGY_TYPES)[number];

export const PTW_ISOLATION_STATUSES = [
  'pending',
  'applied',
  'verified',
  'removed',
] as const;
export type PtwIsolationStatus = (typeof PTW_ISOLATION_STATUSES)[number];

/** One lock-out/tag-out point isolating a hazardous energy source. */
@Entity('pw_isolations')
@Check(
  'CHK_pw_isolation_energy',
  "energy_type IN ('electrical','mechanical','hydraulic','pneumatic','thermal','chemical','gravity','radiation')",
)
@Check(
  'CHK_pw_isolation_status',
  "status IN ('pending','applied','verified','removed')",
)
@Index('IDX_pw_isolation_org_permit', ['organization_id', 'permit_id', 'status'])
@Index('IDX_pw_isolation_org_status', ['organization_id', 'status'])
@Index('IDX_pw_isolation_org_energy', ['organization_id', 'energy_type'])
export class PtwIsolation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  permit_id: string;

  @Column({ type: 'varchar', length: 16, default: 'electrical' })
  energy_type: PtwEnergyType;

  @Column({ length: 200, default: '' })
  isolation_point: string;

  @Column({ length: 80, default: '' })
  lock_number: string;

  @Column({ length: 80, default: '' })
  tag_number: string;

  @Column({ length: 200, default: '' })
  verification_method: string;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: PtwIsolationStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  applied_by: string | null;

  @Column({ length: 200, default: '' })
  applied_by_name: string;

  @Column({ type: 'timestamptz', nullable: true })
  applied_at: Date | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  verified_by: string | null;

  @Column({ length: 200, default: '' })
  verified_by_name: string;

  @Column({ type: 'timestamptz', nullable: true })
  verified_at: Date | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  removed_by: string | null;

  @Column({ length: 200, default: '' })
  removed_by_name: string;

  @Column({ type: 'timestamptz', nullable: true })
  removed_at: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}