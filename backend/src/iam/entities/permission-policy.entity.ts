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
import { Organization } from './organization.entity';

@Entity('permission_policies')
export class PermissionPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 200 })
  description: string;

  @Index()
  @Column()
  organization_id: string;

  @Column({ default: 0 })
  priority: number;

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'simple-json' })
  conditions: {
    resource_types: string[];
    actions: string[];
    principals?: string[];
    attributes?: Record<string, any>;
  };

  @Column({ type: 'simple-json' })
  effect: {
    allow: string[];
    deny: string[];
  };

  @Column({ nullable: true })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;
}