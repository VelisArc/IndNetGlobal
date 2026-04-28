import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, OneToOne, JoinColumn } from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

@Entity('supplier_profiles')
export class SupplierProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @OneToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ default: 'pending' })
  verified_status: string;

  @Column({ type: 'float', nullable: true })
  rating: number;

  @CreateDateColumn()
  created_at: Date;
}
