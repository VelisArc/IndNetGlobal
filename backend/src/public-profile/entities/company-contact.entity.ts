import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CompanyProfile } from './company-profile.entity';

@Entity('company_contacts')
export class CompanyContact {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  company_id: string;

  @Column({ length: 50 })
  contact_type: string; // director, ceo, cfo, cto, procurement_head, sales_head, operations, other

  @Column({ length: 100 })
  first_name: string;

  @Column({ length: 100 })
  last_name: string;

  @Column({ length: 255 })
  email: string;

  @Column({ nullable: true, length: 30 })
  phone: string;

  @Column({ nullable: true, length: 30 })
  mobile: string;

  @Column({ nullable: true, length: 100 })
  designation: string;

  @Column({ nullable: true, length: 100 })
  department: string;

  @Column({ default: true })
  is_primary: boolean;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => CompanyProfile, (company) => company.contacts)
  @JoinColumn({ name: 'company_id' })
  company: CompanyProfile;
}
