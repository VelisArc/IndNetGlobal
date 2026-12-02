import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type SamlLoginSessionStatus = 'pending' | 'completed' | 'failed' | 'expired';

@Entity('sso_saml_login_sessions')
@Index(['organization_id'])
@Index(['organization_id', 'status'])
@Index(['request_id'], { unique: true })
export class SamlLoginSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 36, nullable: true })
  user_id: string | null;

  /** SAML AuthnRequest ID for correlating the response */
  @Column({ length: 100 })
  request_id: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: SamlLoginSessionStatus;

  /** RelayState preserved across the IdP redirect */
  @Column({ length: 500, nullable: true })
  relay_state: string | null;

  /** Encrypted SAML response received from IdP */
  @Column({ type: 'text', nullable: true })
  saml_response: string | null;

  /** Extracted user email from assertion */
  @Column({ length: 255, nullable: true })
  asserted_email: string | null;

  /** Extracted user attributes from assertion */
  @Column({ type: 'simple-json', default: '{}' })
  asserted_attributes: Record<string, any>;

  /** IP address that initiated the login */
  @Column({ length: 50, nullable: true })
  ip_address: string | null;

  @Column({ length: 500, nullable: true })
  user_agent: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
