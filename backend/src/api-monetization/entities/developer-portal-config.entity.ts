import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Developer portal branding/configuration per organization.
 */
@Entity('api_developer_portal_configs')
@Index(['organization_id'], { unique: true })
@Index(['is_enabled'])
export class DeveloperPortalConfig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'portal_name', length: 200 })
  portal_name: string;

  @Column({ type: 'jsonb', nullable: true })
  theme: Record<string, unknown>;

  @Column({ name: 'domains', type: 'jsonb', nullable: true })
  domains: string[];

  @Column({ name: 'is_enabled', type: 'boolean', default: true })
  is_enabled: boolean;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
