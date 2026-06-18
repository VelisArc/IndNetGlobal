import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { CompanyProfile } from './company-profile.entity';

@Entity('reviews')
@Index(['company_id'])
export class Review {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  company_id: string;

  @Index()
  @Column()
  reviewer_id: string;

  @Column()
  reviewer_name: string;

  @Column('decimal', { precision: 2, scale: 1 })
  rating: number;

  @Column({ length: 100 })
  title: string;

  @Column({ type: 'text' })
  comment: string;

  @Column({ length: 50, default: 'product' })
  review_type: string; // product, service, overall

  @Column({ type: 'simple-json', nullable: true })
  response: {
    response_text: string;
    responded_by: string;
    responded_at: string;
  };

  @Column({ default: true })
  is_verified: boolean;

  @Column({ default: false })
  is_approved: boolean;

  @Column({ default: false })
  is_featured: boolean;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => CompanyProfile, (company) => company.reviews)
  @JoinColumn({ name: 'company_id' })
  company: CompanyProfile;
}
