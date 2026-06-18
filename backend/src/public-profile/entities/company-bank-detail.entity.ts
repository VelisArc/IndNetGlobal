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

@Entity('company_bank_details')
export class CompanyBankDetail {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  company_id: string;

  @Column({ length: 200 })
  bank_name: string;

  @Column({ length: 50 })
  branch_name: string;

  @Column({ length: 30 })
  ifsc_code: string;

  @Column({ length: 50 })
  account_number: string;

  @Column({ length: 50 })
  account_type: string; // current, savings

  @Column({ length: 200, nullable: true })
  account_holder_name: string;

  @Column({ type: 'simple-json', nullable: true })
  bank_address: {
    address_line_1: string;
    city: string;
    state: string;
    country: string;
    pin_code: string;
  };

  @Column({ default: false })
  is_primary: boolean;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => CompanyProfile, (company) => company.bank_details)
  @JoinColumn({ name: 'company_id' })
  company: CompanyProfile;
}
