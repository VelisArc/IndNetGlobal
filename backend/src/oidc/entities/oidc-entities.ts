import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type OidcProviderStatus = 'active' | 'inactive';

@Entity('sso_oidc_providers')
@Index(['organization_id'])
@Index(['organization_id', 'status'])
export class OidcProvider {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 120 }) name: string;

  @Column({ length: 20, default: 'oidc' }) type: string;

  @Column({ type: 'varchar', length: 20, default: 'inactive' }) status: OidcProviderStatus;

  @Column({ length: 500 }) issuer_url: string;

  @Column({ length: 100 }) client_id: string;

  @Column({ type: 'text', nullable: true }) client_secret: string | null;

  @Column({ type: 'simple-json', default: '["openid","profile","email"]' }) scopes: string[];

  @Column({ length: 100, default: 'email' }) user_id_claim: string;

  @Column({ type: 'simple-json', default: '[]' }) domain_whitelist: string[];

  @Column({ length: 40, default: 'procurement_manager' }) default_role: string;

  @Column({ default: true }) auto_provision: boolean;

  @Column({ length: 500, nullable: true }) redirect_uri: string | null;

  @Column({ length: 200, nullable: true }) jwks_uri: string | null;

  @Column({ nullable: true }) last_login_at: Date | null;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('oidc_sessions')
@Index(['organization_id', 'user_id'])
@Index(['state'], { unique: true })
export class OidcSession {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 36, nullable: true }) user_id: string | null;

  @Column({ length: 100 }) state: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' }) status: 'pending' | 'completed' | 'failed';

  @Column({ length: 500, nullable: true }) nonce: string | null;

  @Column({ length: 500, nullable: true }) code_verifier: string | null;

  @Column({ length: 255, nullable: true }) asserted_email: string | null;

  @Column({ type: 'simple-json', default: '{}' }) asserted_claims: Record<string, any>;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
