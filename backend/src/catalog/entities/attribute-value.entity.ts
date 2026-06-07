import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('catalog_attribute_values')
@Index(['attribute_id', 'product_id'], { unique: true })
export class AttributeValue {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  product_id: string;

  @Column()
  attribute_id: string;

  @Column({ type: 'text' })
  value: string;

  @Column({ type: 'decimal', precision: 12, scale: 4, nullable: true })
  numeric_value: number;

  @Column({ type: 'simple-json', nullable: true })
  value_range: { min: number; max: number };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
