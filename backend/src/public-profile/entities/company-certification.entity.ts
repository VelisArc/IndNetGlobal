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

@Entity('company_certifications')
export class CompanyCertification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  company_id: string;

  @Column({ length: 100 })
  certification_type: string; // iso_9001, iso_14001, iso_45001, iso_27001, bis, agmark, fssai, ce_marking, ul_certification, custom

  @Column({ length: 100 })
  certification_number: string;

  @Column({ length: 200 })
  issuing_body: string;

  @Column({ type: 'date' })
  issued_date: string;

  @Column({ type: 'date' })
  expiry_date: string;

  @Column({ default: true })
  is_active: boolean;

  @Column({ nullable: true, length: 500 })
  document_url: string;

  @Column({ type: 'text', nullable: true })
  scope_of_certification: string;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => CompanyProfile, (company) => company.certifications)
  @JoinColumn({ name: 'company_id' })
  company: CompanyProfile;
}
