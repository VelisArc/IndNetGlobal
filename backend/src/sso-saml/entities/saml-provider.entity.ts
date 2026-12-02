import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type SamlProviderStatus = 'active' | 'inactive' | 'error';

@Entity('sso_saml_providers')
@Index(['organization_id'])
@Index(['organization_id', 'status'])
export class SamlProvider {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 120 })
  name: string;

  @Column({ length: 40, default: 'saml' })
  type: string;

  @Column({ type: 'varchar', length: 20, default: 'inactive' })
  status: SamlProviderStatus;

  /** Identity Provider SSO URL (SAML endpoint) */
  @Column({ length: 500 })
  sso_url: string;

  /** Identity Provider Entity ID */
  @Column({ length: 300 })
  entity_id: string;

  /** IdP X.509 signing certificate (PEM) */
  @Column({ type: 'text', nullable: true })
  idp_certificate: string | null;

  /** Service Provider Entity ID (this platform) */
  @Column({ length: 300, nullable: true })
  sp_entity_id: string | null;

  /** ACS (Assertion Consumer Service) URL */
  @Column({ length: 500, nullable: true })
  acs_url: string;

  /** Optional certificate/private key for signing SP requests */
  @Column({ type: 'text', nullable: true })
  sp_private_key: string | null;

  @Column({ type: 'text', nullable: true })
  sp_certificate: string | null;

  /** NameID format (e.g. urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress) */
  @Column({ length: 100, default: 'urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress' })
  name_id_format: string;

  /** Attribute mapping from SAML assertion to platform user fields */
  @Column({ type: 'simple-json', default: '{}' })
  attribute_mapping: Record<string, string>;

  /** Allowed email domains for auto-provisioning */
  @Column({ type: 'simple-json', default: '[]' })
  domain_whitelist: string[];

  /** Default role assigned to auto-provisioned users */
  @Column({ length: 40, default: 'procurement_manager' })
  default_role: string;

  /** Whether to auto-provision users on first login */
  @Column({ default: true })
  auto_provision: boolean;

  /** Whether just-in-time group/role sync is enabled */
  @Column({ default: false })
  jit_group_sync: boolean;

  @Column({ type: 'simple-json', nullable: true })
  last_error: Record<string, any> | null;

  @Column({ type: 'int', default: 0 })
  login_count: number;

  @Column({ nullable: true })
  last_login_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
