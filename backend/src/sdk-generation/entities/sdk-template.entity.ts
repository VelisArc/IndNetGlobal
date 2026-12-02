import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('sdk_templates')
export class SdkTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  language: string;

  @Column({ type: 'text' })
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text', nullable: true })
  template_content: string;

  @Column({ type: 'jsonb' })
  metadata: Record<string, any>;

  @Column({ default: true })
  is_active: boolean;

  @Column({ nullable: true })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}