import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { ApiVersion } from './api-version.entity';

@Entity('api_definitions')
@Index(['organization_id'])
@Index(['status'])
@Index(['category'])
@Index(['name'])
export class ApiDefinition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  @Index()
  category: string;

  @Column({ type: 'simple-array', nullable: true })
  tags: string[];

  @Column({
    type: 'enum',
    enum: ['draft', 'published', 'deprecated', 'archived'],
    default: 'draft',
  })
  status: string;

  @Column({ default: 1 })
  version: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  openapi_spec: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  updated_by: string;

  @OneToMany(() => ApiVersion, (version) => version.api)
  versions: ApiVersion[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}