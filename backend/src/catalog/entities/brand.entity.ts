import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

@Entity('catalog_brands')
@Index(['name'], { unique: true })
export class Brand {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 200, nullable: true })
  display_name: string;

  @Column({ nullable: true, length: 500 })
  logo_url: string;

  @Column({ nullable: true, length: 500 })
  website: string;

  @Column({ nullable: true, length: 100 })
  country_of_origin: string;

  @Column({ nullable: true, type: 'int' })
  founded_year: number;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ default: 'active', length: 20 })
  status: string;

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: 0 })
  product_count: number;

  @Column({ type: 'simple-json', nullable: true })
  certifications: string[];

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Index()
  @Column({ nullable: true })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
