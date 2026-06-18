import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

@Entity('catalog_categories')
@Index(['parent_id'])
@Index(['organization_id'])
export class Category {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  parent_id: string;

  @Column()
  name: string;

  @Column({ nullable: true, length: 200 })
  slug: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ nullable: true, length: 500 })
  image_url: string;

  @Column({ default: 0 })
  sort_order: number;

  @Column({ default: 0 })
  level: number;

  @Column({ nullable: true, length: 200 })
  meta_title: string;

  @Column({ nullable: true, type: 'text' })
  meta_description: string;

  @Column({ default: 'active', length: 20 })
  status: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Category, (category) => category.children, {
    nullable: true,
  })
  @JoinColumn({ name: 'parent_id' })
  parent: Category;

  @OneToMany(() => Category, (category) => category.parent)
  children: Category[];

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
