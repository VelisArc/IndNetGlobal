import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ScimGroupStatus = {
  ACTIVE: 'active',
  INACTIVE: 'inactive',
} as const;
export type ScimGroupStatus = (typeof ScimGroupStatus)[keyof typeof ScimGroupStatus];

@Entity('scim_groups')
@Index(['organizationId', 'displayName'], { unique: true })
@Index(['organizationId', 'externalId'], { unique: true })
export class ScimGroup {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'external_id', nullable: true })
  externalId?: string | null;

  @Column()
  displayName!: string;

  @Column('simple-json', { nullable: true })
  members?: Array<{
    value: string;
    display?: string;
    type: 'User';
  }> | null;

  @Column('simple-json', { nullable: true })
  meta?: {
    created?: string;
    lastModified?: string;
    version?: string;
  };

  @Column({ name: 'status', length: 16, default: 'active' })
  status!: ScimGroupStatus;

  @Column({ name: 'created_by' })
  createdBy!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
