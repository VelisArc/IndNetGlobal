import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
} from 'typeorm';
import { DataImportTemplate } from './data-import-template.entity';

@Entity('data_import_field_mappings')
@Index(['template_id'])
@Index(['sort_order'])
export class DataImportFieldMapping {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  template_id: string;

  @ManyToOne(() => DataImportTemplate, (template) => template.mappings, {
    onDelete: 'CASCADE',
  })
  template: DataImportTemplate;

  @Column({ length: 200 })
  source_field: string;

  @Column({ length: 200 })
  target_field: string;

  @Column({
    length: 30,
    default: 'none',
  })
  transform: 'trim' | 'uppercase' | 'lowercase' | 'number' | 'date' | 'boolean' | 'none';

  @Column({ default: false })
  required: boolean;

  @Column({ type: 'simple-json', nullable: true })
  default_value: any;

  @Column({ default: false })
  is_key: boolean;

  @Column({ default: 0 })
  sort_order: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
