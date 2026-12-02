import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
} from 'typeorm';

@Entity('api_contracts')
@Index(['organization_id'])
@Index(['api_id'])
@Index(['status'])
@Index(['contract_type'])
export class ApiContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  api_id: string;

  @Column({ length: 100 })
  @Index()
  contract_type: string;

  @Column({
    type: 'enum',
    enum: ['draft', 'active', 'expired', 'terminated'],
    default: 'draft',
  })
  status: string;

  @Column({ type: 'date' })
  effective_from: Date;

  @Column({ type: 'date', nullable: true })
  effective_to: Date;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  terms: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  service_level_agreement: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  rate_limits: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  quotas: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  security_requirements: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  updated_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}