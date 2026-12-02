import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from './organization.entity';

export enum RoleTemplateType {
  STANDARD = 'standard',
  CUSTOM = 'custom',
  PROJECT = 'project',
}

@Entity('role_templates')
export class RoleTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 50 })
  code: string;

  @Column({ length: 50 })
  type: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Index()
  @Column()
  organization_id: string;

  @Column({ type: 'simple-json' })
  permissions: string[];

  @Column({ type: 'simple-json', nullable: true })
  inherited_permissions: string[];

  @Column({ default: 0 })
  slot_count: number;

  @Column({ default: 0 })
  total_users: number;

  @Column({ default: true })
  is_active: boolean;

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