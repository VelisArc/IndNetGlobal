import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ScimUserStatus = {
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  PENDING: 'pending',
} as const;
export type ScimUserStatus = (typeof ScimUserStatus)[keyof typeof ScimUserStatus];

@Entity('scim_users')
@Index(['organizationId', 'externalId'], { unique: true })
@Index(['organizationId', 'userName'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'emails'])
export class ScimUser {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'external_id', nullable: true })
  externalId?: string | null;

  @Column()
  userName!: string;

  @Column({ name: 'display_name', nullable: true })
  displayName?: string | null;

  @Column('simple-json')
  name!: {
    familyName?: string;
    givenName?: string;
    middleName?: string;
    honorificPrefix?: string;
    honorificSuffix?: string;
    formatted?: string;
  };

  @Column('simple-json')
  emails!: Array<{
    value: string;
    type: string;
    primary: boolean;
  }>;

  @Column('simple-json', { nullable: true })
  phoneNumbers?: Array<{
    value: string;
    type: string;
    primary: boolean;
  }> | null;

  @Column('simple-json', { nullable: true })
  addresses?: Array<{
    streetAddress?: string;
    locality?: string;
    region?: string;
    postalCode?: string;
    country?: string;
    formatted?: string;
    type: string;
  }> | null;

  @Column('simple-json', { nullable: true })
  groups?: Array<{
    value: string;
    display?: string;
  }> | null;

  @Column('simple-json', { nullable: true })
  roles?: Array<{
    value: string;
    display?: string;
    type?: string;
  }> | null;

  @Column({ name: 'active', default: true })
  active!: boolean;

  @Column({ name: 'status', length: 16, default: 'active' })
  status!: ScimUserStatus;

  @Column({ name: 'password', nullable: true })
  password?: string | null;

  @Column({ name: 'created_by' })
  createdBy!: string;

  @Column({ name: 'last_modified_by', nullable: true })
  lastModifiedBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
