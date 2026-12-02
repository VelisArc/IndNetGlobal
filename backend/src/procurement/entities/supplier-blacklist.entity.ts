import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';

/**
 * Buyer-scoped supplier blocklist. The legacy `supplier_profiles.is_blacklisted`
 * flag is global, so one tenant blocking a supplier hid it from every other
 * tenant. Blocks must be private to the organisation that created them;
 */
@Entity('procurement_supplier_blacklists')
@Index(['organization_id', 'supplier_profile_id'], { unique: true })
export class SupplierBlacklist {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  organization_id: string;

  @Index()
  @Column()
  supplier_profile_id: string;

  @Column({ nullable: true, type: 'text' })
  reason: string;

  @Column({ nullable: true })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => SupplierProfile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'supplier_profile_id' })
  supplier_profile: SupplierProfile;
}

