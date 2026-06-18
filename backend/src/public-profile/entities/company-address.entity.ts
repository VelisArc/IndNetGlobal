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

@Entity('company_addresses')
export class CompanyAddress {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  company_id: string;

  @Column({ length: 50 })
  address_type: string; // headquarters, branch, warehouse, factory, registered, billing, shipping

  @Column({ length: 500 })
  address_line_1: string;

  @Column({ nullable: true, length: 500 })
  address_line_2: string;

  @Column({ length: 200 })
  city: string;

  @Column({ length: 200 })
  state: string;

  @Column({ length: 100 })
  country: string;

  @Column({ length: 20 })
  pin_code: string;

  @Column({ nullable: true, length: 100 })
  district: string;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  latitude: number;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  longitude: number;

  @Column({ default: true })
  is_primary: boolean;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => CompanyProfile, (company) => company.addresses)
  @JoinColumn({ name: 'company_id' })
  company: CompanyProfile;
}
