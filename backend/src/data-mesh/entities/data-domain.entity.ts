import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum DataDomainType {
  SOURCE = 'source',
  TRANSFORM = 'transform',
  CONSUME = 'consume',
  SHARED = 'shared',
}

export enum DataDomainStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
}

export enum DataProductStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
}

@Entity('data_domains')
@Index(['organization_id', 'status'])
@Index(['domain_type'])
@Index(['created_at'])
export class DataDomain {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DataDomainType })
  domain_type: DataDomainType;

  @Column({ type: 'enum', enum: DataDomainStatus, default: DataDomainStatus.ACTIVE })
  status: DataDomainStatus;

  @Column({ type: 'jsonb', default: [] })
  data_products: any[];

  @Column({ type: 'jsonb', default: {} })
  data_contracts: any;

  @Column({ type: 'jsonb', default: {} })
  schema_registry: any;

  @Column({ type: 'jsonb', default: {} })
  governance_policies: any;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ type: 'jsonb', default: [] })
  owners: string[];

  @Column({ type: 'jsonb', default: [] })
  consumers: string[];

  @Column({ type: 'integer', default: 0 })
  dataset_count: number;

  @Column({ type: 'integer', default: 0 })
  pipeline_count: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  quality_score: number;

  @Column({ type: 'text', nullable: true })
  catalog_url: string;

  @Column({ type: 'text', nullable: true })
  documentation_url: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('data_domain_contracts')
@Index(['organization_id', 'domain_id'])
@Index(['version'])
@Index(['created_at'])
export class DataDomainContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  domain_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'varchar' })
  version: string;

  @Column({ type: 'jsonb', default: {} })
  schema: any;

  @Column({ type: 'jsonb', default: {} })
  sla: any;

  @Column({ type: 'jsonb', default: [] })
  consumers: string[];

  @Column({ type: 'jsonb', default: {} })
  quality_rules: any;

  @Column({ type: 'boolean', default: false })
  is_active: boolean;

  @Column({ type: 'timestamp with time zone', nullable: true })
  effective_from: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  effective_to: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
