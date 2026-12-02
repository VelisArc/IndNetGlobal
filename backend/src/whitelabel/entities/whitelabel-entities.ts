import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type DomainStatus = 'pending' | 'verified' | 'active' | 'failed' | 'expired';

@Entity('whitelabel_domains')
@Index(['organization_id'], { unique: true })
@Index(['organization_id', 'status'])
export class WhitelabelDomain {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 255, unique: true }) domain: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' }) status: DomainStatus;

  @Column({ type: 'simple-json', default: '{}' }) dns_records: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' }) verification_records: Record<string, any>;

  @Column({ default: false }) is_primary: boolean;

  @Column({ length: 200, nullable: true }) ssl_certificate_id: string | null;

  @Column({ nullable: true }) ssl_expires_at: Date | null;

  @Column({ type: 'simple-json', default: '{}' }) branding: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' }) email_settings: Record<string, any>;

  @Column({ nullable: true }) verified_at: Date | null;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('whitelabel_email_configs')
@Index(['organization_id'], { unique: true })
export class WhitelabelEmailConfig {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 255 }) from_name: string;

  @Column({ length: 255 }) from_email: string;

  @Column({ length: 255, nullable: true }) reply_to: string | null;

  @Column({ type: 'simple-json', default: '{}' }) dkim_records: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' }) spf_record: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' }) dmarc_record: Record<string, any>;

  @Column({ default: false }) dkim_verified: boolean;

  @Column({ default: false }) spf_verified: boolean;

  @Column({ default: false }) dmarc_verified: boolean;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
