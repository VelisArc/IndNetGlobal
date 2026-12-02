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
import { ApiDefinition } from './api-definition.entity';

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

  @Column({ type: 'uuid', nullable: true })
  @Index()
  api_id: string | null;

  @ManyToOne(() => ApiDefinition, (api) => api.versions, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'api_id' })
  api?: ApiDefinition;

  @Column({ type: 'int', default: 1 })
  @Index()
  version_number: number;

  @Column({ type: 'varchar', length: 64, nullable: true })
  version: string | null;

  @Column({
    type: 'varchar',
    length: 32,
    default: 'draft',
  })
  status: string;

  @Column({ length: 200, default: '' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  endpoints: string[] | null;

  @Column({ type: 'timestamp with time zone', nullable: true })
  sunset_date: Date | null;

  @Column({ type: 'text', nullable: true })
  migration_guide: string | null;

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