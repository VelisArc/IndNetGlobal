import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Category } from './category.entity';

@Entity('catalog_attributes')
@Index(['category_id'])
export class Attribute {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 100 })
  label: string;

  @Column({ length: 50 })
  attribute_type: string;

  @Column({ nullable: true })
  category_id: string;

  @Column({ default: false })
  is_required: boolean;

  @Column({ default: false })
  is_filterable: boolean;

  @Column({ default: false })
  is_searchable: boolean;

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: 0 })
  sort_order: number;

  @Column({ type: 'simple-json', nullable: true })
  options: { label: string; value: string }[];

  @Column({ type: 'text', nullable: true })
  validation_rules: string;

  @Column({ nullable: true })
  unit: string;

  @ManyToOne(() => Category)
  @JoinColumn({ name: 'category_id' })
  category: Category;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
