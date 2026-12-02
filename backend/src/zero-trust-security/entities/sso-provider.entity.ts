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

export enum SsoProviderType {
  SAML = 'saml',
  OIDC = 'oidc',
  OAUTH2 = 'oauth2',
}

export enum SsoProviderStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

@Entity('sso_providers')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'provider_type'])
export class SsoProvider {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  provider_name: string;

  @Column({ type: 'simple-enum', enum: SsoProviderType })
  provider_type: SsoProviderType;

  @Column({ type: 'varchar', length: 200 })
  issuer_url: string;

  @Column({ type: 'text', nullable: true })
  metadata_url: string;

  @Column({ type: 'text', nullable: true })
  metadata_xml: string;

  @Column({ type: 'text', nullable: true })
  client_id: string;

  @Column({ type: 'text', nullable: true })
  client_secret_encrypted: string;

  @Column({ type: 'text', nullable: true })
  signing_certificate: string;

  @Column({ type: 'text', nullable: true })
  encryption_certificate: string;

  @Column('simple-json', { nullable: true })
  attribute_mapping: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  redirect_uri: string;

  @Column('simple-json', { nullable: true })
  allowed_domains: string[];

  @Column({ type: 'boolean', default: false })
  auto_provision_users: boolean;

  @Column({ type: 'boolean', default: true })
  require_email_verification: boolean;

  @Column({ type: 'simple-enum', enum: SsoProviderStatus, default: SsoProviderStatus.INACTIVE })
  status: SsoProviderStatus;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
