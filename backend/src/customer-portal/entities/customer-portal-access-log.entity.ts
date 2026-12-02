import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CustomerPortalEntity } from './customer-portal.entity';

export enum CustomerPortalAccessType {
  LOGIN = 'login',
  LOGOUT = 'logout',
  VIEW_PRODUCT = 'view_product',
  VIEW_ORDER = 'view_order',
  PLACE_ORDER = 'place_order',
  VIEW_INVOICE = 'view_invoice',
  DOWNLOAD_INVOICE = 'download_invoice',
  MAKE_PAYMENT = 'make_payment',
  UPDATE_PROFILE = 'update_profile',
  REQUEST_QUOTE = 'request_quote',
  VIEW_CATALOG = 'view_catalog',
  SEARCH = 'search',
  FAILED_LOGIN = 'failed_login',
  PASSWORD_RESET = 'password_reset',
  SESSION_EXPIRED = 'session_expired',
}

@Entity('customer_portal_access_logs')
@Index(['organization_id', 'customer_id'])
@Index(['organization_id', 'created_at'])
@Index(['customer_id', 'access_type'])
@Index(['ip_address'])
export class CustomerPortalAccessLogEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  customer_id: string;

  @ManyToOne(() => CustomerPortalEntity, (customer) => customer.access_logs)
  @JoinColumn({ name: 'customer_id' })
  customer: CustomerPortalEntity;

  @Column({
    type: 'simple-enum',
    enum: CustomerPortalAccessType,
  })
  access_type: CustomerPortalAccessType;

  @Column({ type: 'varchar', length: 45 })
  ip_address: string;

  @Column({ type: 'text', nullable: true })
  user_agent: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  referrer: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: {
    product_id?: string;
    order_id?: string;
    invoice_id?: string;
    search_query?: string;
    page_url?: string;
    duration_ms?: number;
    error?: string;
    device_type?: 'desktop' | 'mobile' | 'tablet';
    browser?: string;
    os?: string;
  };

  @Column({ type: 'boolean', default: true })
  success: boolean;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @CreateDateColumn()
  created_at: Date;
}