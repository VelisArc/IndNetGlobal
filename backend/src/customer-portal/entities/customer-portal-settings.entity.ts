import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

@Entity('customer_portal_settings')
@Index(['organization_id'], { unique: true })
@Unique(['organization_id'])
export class CustomerPortalSettingsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'boolean', default: true })
  portal_enabled: boolean;

  @Column({ type: 'boolean', default: false })
  self_registration_enabled: boolean;

  @Column({ type: 'boolean', default: true })
  require_approval: boolean;

  @Column({ type: 'boolean', default: true })
  credit_check_enabled: boolean;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 100000 })
  default_credit_limit: number;

  @Column({ type: 'int', default: 30 })
  payment_terms_days: number;

  @Column({ type: 'boolean', default: true })
  show_pricing: boolean;

  @Column({ type: 'boolean', default: true })
  show_inventory: boolean;

  @Column({ type: 'boolean', default: false })
  allow_guest_checkout: boolean;

  @Column({ type: 'simple-json', nullable: true })
  branding: {
    logo_url: string;
    primary_color: string;
    secondary_color: string;
    company_name: string;
    favicon_url: string;
    custom_css: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  notification_templates: {
    welcome_email: string;
    approval_email: string;
    rejection_email: string;
    order_confirmation: string;
    shipment_notification: string;
    invoice_notification: string;
    payment_reminder: string;
    credit_limit_warning: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  integrations: {
    whatsapp_enabled: boolean;
    sms_enabled: boolean;
    email_enabled: boolean;
    webhook_url: string;
    webhook_secret: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  features: {
    order_history: boolean;
    invoice_download: boolean;
    payment_online: boolean;
    returns_management: boolean;
    wishlist: boolean;
    comparison: boolean;
    bulk_order: boolean;
    recurring_orders: boolean;
    quote_request: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  seo: {
    meta_title: string;
    meta_description: string;
    og_image: string;
    canonical_url: string;
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}