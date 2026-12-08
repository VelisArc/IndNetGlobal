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

export enum ApiLifecycleStage {
  DESIGN = 'design',
  DEVELOP = 'develop',
  DEPRECATE = 'deprecate',
  RETIRE = 'retire',
  SUNSET = 'sunset',
}

export enum ApiLifecyclePolicyStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

export enum ApiDeprecationNotice {
  NONE = 'none',
  UPCOMING = 'upcoming',
  ACTIVE = 'active',
}

@Entity('api_lifecycle_policies')
@Index(['organization_id', 'status'])
@Index(['stage'])
export class ApiLifecyclePolicy {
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

  @Column({ type: 'varchar' })
  api_id: string;

  @Column({ type: 'varchar' })
  api_version: string;

  @Column({
    type: 'enum',
    enum: ApiLifecycleStage,
    default: ApiLifecycleStage.DESIGN,
  })
  stage: ApiLifecycleStage;

  @Column({
    type: 'enum',
    enum: ApiLifecyclePolicyStatus,
    default: ApiLifecyclePolicyStatus.ACTIVE,
  })
  status: ApiLifecyclePolicyStatus;

  @Column({ type: 'text', nullable: true })
  deprecation_date: string;

  @Column({ type: 'text', nullable: true })
  sunset_date: string;

  @Column({ type: 'jsonb', default: [] })
  versions: string[];

  @Column({ type: 'jsonb', default: {} })
  migration_guide: any;

  @Column({ type: 'jsonb', default: {} })
  notification_config: any;

  @Column({ type: 'jsonb', default: {} })
  compliance_rules: any;

  @Column({ type: 'integer', default: 0 })
  consumer_count: number;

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

@Entity('api_lifecycle_versions')
@Index(['organization_id', 'policy_id'])
@Index(['version'])
export class ApiLifecycleVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  policy_id: string;

  @Column({ type: 'varchar' })
  version: string;

  @Column({ type: 'enum', enum: ApiLifecycleStage, default: ApiLifecycleStage.DESIGN })
  stage: ApiLifecycleStage;

  @Column({ type: 'text', nullable: true })
  release_date: string;

  @Column({ type: 'text', nullable: true })
  deprecation_date: string;

  @Column({ type: 'text', nullable: true })
  sunset_date: string;

  @Column({ type: 'jsonb', default: {} })
  changelog: any;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'jsonb', nullable: true })
  breaking_changes: any;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
