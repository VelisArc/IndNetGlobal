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

@Entity('company_documents')
@Index(['verification_status'])
export class CompanyDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  company_id: string;

  @Column({ length: 100 })
  document_type: string; // gst_certificate, pan_card, cin, iec, msme, iso_certificate, bis_certificate, nda, mou, etc.

  @Column({ length: 300 })
  document_name: string;

  @Column({ length: 500 })
  document_url: string;

  @Column({ nullable: true, length: 100 })
  document_number: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50, default: 'pending' })
  verification_status: string; // pending, verified, rejected

  @Column({ nullable: true })
  verified_by: string;

  @Column({ nullable: true })
  verified_at: Date;

  @Column({ nullable: true, type: 'date' })
  expiry_date: string;

  @Column({ default: true })
  is_active: boolean;

  // Only documents explicitly marked public are exposed through the
  // unauthenticated company profile endpoint. Sensitive KYC documents
  // (GST/PAN/NDA/MOU) default to private.
  @Column({ default: false })
  is_public: boolean;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  file_size_mb: number;

  @Column({ length: 20, nullable: true })
  file_format: string;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => CompanyProfile, (company) => company.documents)
  @JoinColumn({ name: 'company_id' })
  company: CompanyProfile;
}
