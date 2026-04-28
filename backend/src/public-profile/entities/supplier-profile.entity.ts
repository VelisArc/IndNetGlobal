import { Entity, PrimaryGeneratedColumn, Column, OneToOne, JoinColumn } from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

@Entity('supplier_profiles')
export class SupplierProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  org_id: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ default: 'unverified' })
  verified_status: string; // e.g., unverified, pending, verified

  @Column('decimal', { precision: 3, scale: 2, nullable: true })
  rating: number;

  @OneToOne(() => Organization)
  @JoinColumn({ name: 'org_id' })
  organization: Organization;
}
