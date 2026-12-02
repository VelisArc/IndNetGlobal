import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

@Entity('api_versions')
@Index(['organization_id'])
@Index(['api_id'])
@Index(['status'])
@Index(['version_number'])
export class ApiVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  api_id: string;

  @Column({ type: 'uuid' })
  @Index()
  version_number: number;

  @Column({
    type: 'enum',
    enum: ['draft', 'published', 'deprecated', 'superseded'],
    default: 'draft',
  })
  status: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  openapi_spec: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  server_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  security_schemes: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  deprecation_info: Record<string, any>;

  @Column({ nullable: true })
  deprecation_date: Date;

  @Column({ type: 'text', nullable: true })
  deprecation_notes: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  updated_by: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  retired_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}