import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { CompanyProfile } from './company-profile.entity';

@Entity('product_specializations')
export class ProductSpecialization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  company_id: string;

  @Column({ length: 200 })
  category_name: string;

  @Column({ nullable: true, length: 500 })
  description: string;

  @Column({ type: 'text', nullable: true })
  capabilities: string[];

  @Column({ length: 50, default: 'manufacturing' })
  specialization_type: string; // manufacturing, trading, oem, odm, design

  @Column({ nullable: true, type: 'date' })
  since_year: string;

  @OneToMany(() => Capability, (cap) => cap.company)
  capabilities_list: Capability[];

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => CompanyProfile, (company) => company.product_specializations)
  @JoinColumn({ name: 'company_id' })
  company: CompanyProfile;
}

@Entity('capabilities')
export class Capability {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  company_id: string;

  @Column({ length: 200 })
  capability_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50 })
  capability_type: string;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => CompanyProfile, (company) => company.capabilities)
  @JoinColumn({ name: 'company_id' })
  company: CompanyProfile;
}
