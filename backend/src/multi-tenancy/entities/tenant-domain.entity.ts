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
import { Tenant } from './tenant.entity';

export enum TenantDomainStatus {
  PENDING = 'pending',
  VERIFYING = 'verifying',
  VERIFIED = 'verified',
  FAILED = 'failed',
  EXPIRED = 'expired',
}

export enum TenantDomainType {
  PRIMARY = 'primary',
  ALIAS = 'alias',
  SUBDOMAIN = 'subdomain',
  WILDCARD = 'wildcard',
}

@Entity('tenant_domains')
@Index(['tenant_id', 'domain'], { unique: true })
@Index(['tenant_id', 'status'])
@Index(['domain'], { unique: true })
export class TenantDomain {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  tenant_id: string;

  @ManyToOne(() => Tenant)
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;

  @Column({ length: 255 })
  domain: string; // e.g., 'app.example.com', '*.example.com'

  @Column({
    type: 'enum',
    enum: TenantDomainType,
    default: TenantDomainType.ALIAS,
  })
  type: TenantDomainType;

  @Column({
    type: 'enum',
    enum: TenantDomainStatus,
    default: TenantDomainStatus.PENDING,
  })
  status: TenantDomainStatus;

  @Column({ type: 'boolean', default: false })
  is_primary: boolean;

  @Column({ nullable: true })
  ssl_certificate_id: string; // Reference to SSL certificate

  @Column('simple-json', { nullable: true })
  ssl_config: {
    provider: 'letsencrypt' | 'cloudflare' | 'aws_acm' | 'custom' | 'manual';
    auto_renew: boolean;
    certificate_arn?: string;
    certificate_body?: string;
    private_key?: string;
    chain?: string;
    expires_at?: Date;
  };

  @Column('simple-json', { nullable: true })
  dns_config: {
    provider: 'cloudflare' | 'aws_route53' | 'godaddy' | 'namecheap' | 'custom';
    zone_id?: string;
    records: Array<{
      type: 'A' | 'AAAA' | 'CNAME' | 'TXT' | 'MX';
      name: string;
      value: string;
      ttl: number;
      priority?: number;
    }>;
    verification_token?: string;
  };

  @Column({ nullable: true })
  verified_at: Date;

  @Column({ nullable: true })
  verification_method: 'dns' | 'http' | 'email';

  @Column('simple-json', { nullable: true })
  verification_details: Record<string, any>;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ nullable: true })
  last_checked_at: Date;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}