import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('p2p_match_tolerance_rules')
@Index(['organization_id'])
@Index(['is_default'])
export class P2PMatchToleranceRule {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', nullable: true })
  organizationId?: string | null;

  @Column({ default: false })
  isDefault!: boolean;

  @Column('decimal', { precision: 5, scale: 2, default: 2 })
  quantityTolerancePct!: number;

  @Column('decimal', { precision: 5, scale: 2, default: 2 })
  priceTolerancePct!: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  amountTolerance!: number;

  @Column({ default: true })
  enabled!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
