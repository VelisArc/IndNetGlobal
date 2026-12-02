import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

@Entity('generated_sdks')
export class GeneratedSdk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  api_id: string;

  @Column({ length: 50 })
  language: string;

  @Column({ type: 'text' })
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text' })
  package_name: string;

  @Column({ nullable: true })
  version: string;

  @Column({ nullable: true })
  download_url: string;

  @Column({ nullable: true })
  download_token: string;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ default: 0 })
  download_count: number;

  @Column({ default: false })
  is_featured: boolean;

  @Column({ type: 'jsonb', nullable: true })
  config: Record<string, any>;

  @Column({ nullable: true })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ nullable: true })
  deleted_at: Date;
}