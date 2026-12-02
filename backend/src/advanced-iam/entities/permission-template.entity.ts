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
import { Organization } from '../../iam/entities/organization.entity';

export enum PermissionTemplateType {
  ROLE_BASED = 'role_based',
  RESOURCE_BASED = 'resource_based',
  CONDITIONAL = 'conditional',
  HIERARCHICAL = 'hierarchical',
}

@Entity('advanced_iam_permission_templates')
export class PermissionTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  @Index()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: PermissionTemplateType })
  template_type: PermissionTemplateType;

  @Column({ length: 100 })
  @Index()
  organization_id: string;

  @Column({ type: 'simple-json' })
  permissions: string[];

  @Column({ type: 'simple-json', nullable: true })
  conditions: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  resource_scopes: Record<string, string[]>;

  @Column({ nullable: true })
  parent_template_id: string;

  @Column({ default: 0 })
  inheritance_level: number;

  @Column({ default: 'draft' })
  status: 'draft' | 'active' | 'deprecated';

  @Column({ default: false })
  is_system: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => PermissionTemplate, { nullable: true })
  @JoinColumn({ name: 'parent_template_id' })
  parent_template: PermissionTemplate;

  @OneToMany(() => PermissionTemplate, (template) => template.parent_template)
  children: PermissionTemplate[];
}