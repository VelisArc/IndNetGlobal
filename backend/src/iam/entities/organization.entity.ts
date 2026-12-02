import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { User } from './user.entity';

@Entity('iam_organizations')
export class Organization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 100 })
  type: string;

  @Column({ nullable: true, length: 50 })
  tax_id: string;

  @Column({ nullable: true, length: 50 })
  email: string;

  @Column({ nullable: true, length: 30 })
  phone: string;

  @Column({ nullable: true, length: 500 })
  website: string;

  @Column({ nullable: true, length: 500 })
  address: string;

  @Column({ nullable: true, length: 100 })
  city: string;

  @Column({ nullable: true, length: 100 })
  state: string;

  @Column({ nullable: true, length: 100 })
  country: string;

  @Column({ nullable: true, length: 20 })
  pin_code: string;

  @Column({ nullable: true, length: 50 })
  registration_number: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50, default: 'draft' })
  status: string;

  @Column({ length: 50, default: 'unverified' })
  verification_status: string;

  @Column({ type: 'simple-json', nullable: true })
  social_links: {
    linkedin?: string;
    facebook?: string;
    twitter?: string;
    instagram?: string;
  };

  @Column({ nullable: true, length: 500 })
  logo_url: string;

  @Column({ nullable: true, length: 500 })
  cover_image_url: string;

  @Column({ type: 'simple-json', nullable: true })
  preferences: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  settings: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  latitude: number;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  longitude: number;

  @Column({ default: true })
  is_active: boolean;

  @OneToMany(() => User, (user) => user.organization)
  users: User[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export { Organization as OrganizationEntity };
