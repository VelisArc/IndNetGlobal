import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum PolicyEffect {
  ALLOW = 'allow',
  DENY = 'deny',
}

export enum PolicyStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

@Entity('access_policies')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'effect'])
export class AccessPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  policy_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: PolicyEffect })
  effect: PolicyEffect;

  @Column('simple-json')
  conditions: Record<string, any>;

  @Column('simple-json')
  actions: string[];

  @Column('simple-json')
  resources: string[];

  @Column({ type: 'int', default: 100 })
  priority: number;

  @Column({ type: 'simple-enum', enum: PolicyStatus, default: PolicyStatus.ACTIVE })
  status: PolicyStatus;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
