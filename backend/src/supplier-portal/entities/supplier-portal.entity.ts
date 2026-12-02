import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { TaxInvoice } from '../../compliance/entities/tax-invoice.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';

export enum SupplierPortalUserRole {
  ADMIN = 'admin',
  SALES_MANAGER = 'sales_manager',
  ACCOUNT_MANAGER = 'account_manager',
  OPERATIONS = 'operations',
  FINANCE = 'finance',
  VIEWER = 'viewer',
}

export enum SupplierPortalUserStatus {
  INVITED = 'invited',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  DEACTIVATED = 'deactivated',
}

export enum RFQStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  RESPONDED = 'responded',
  AWARDED = 'awarded',
  CLOSED = 'closed',
  CANCELLED = 'cancelled',
}

export enum QuoteStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  WITHDRAWN = 'withdrawn',
}

export enum OrderAcknowledgmentStatus {
  PENDING = 'pending',
  ACKNOWLEDGED = 'acknowledged',
  REJECTED = 'rejected',
  PARTIAL = 'partial',
  CHANGES_REQUESTED = 'changes_requested',
}

export enum ShipmentStatus {
  PLANNED = 'planned',
  PICKED_UP = 'picked_up',
  IN_TRANSIT = 'in_transit',
  DELIVERED = 'delivered',
  EXCEPTION = 'exception',
  CANCELLED = 'cancelled',
}

export enum InvoiceStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  PAID = 'paid',
  OVERDUE = 'overdue',
  DISPUTED = 'disputed',
  CANCELLED = 'cancelled',
}

export enum PaymentStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  REFUNDED = 'refunded',
  PARTIAL = 'partial',
}

export enum DocumentType {
  CONTRACT = 'contract',
  CERTIFICATE = 'certificate',
  INSURANCE = 'insurance',
  COMPLIANCE = 'compliance',
  FINANCIAL = 'financial',
  TECHNICAL = 'technical',
  MARKETING = 'marketing',
  OTHER = 'other',
}

export enum NotificationType {
  RFQ_RECEIVED = 'rfq_received',
  QUOTE_REQUESTED = 'quote_requested',
  ORDER_RECEIVED = 'order_received',
  ORDER_CHANGED = 'order_changed',
  SHIPMENT_UPDATE = 'shipment_update',
  INVOICE_SUBMITTED = 'invoice_submitted',
  PAYMENT_RECEIVED = 'payment_received',
  PAYMENT_OVERDUE = 'payment_overdue',
  DOCUMENT_REQUESTED = 'document_requested',
  PERFORMANCE_REVIEW = 'performance_review',
  CONTRACT_EXPIRING = 'contract_expiring',
  SYSTEM_ANNOUNCEMENT = 'system_announcement',
}

@Entity('supplier_portal_users')
@Index(['organization_id', 'email'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['supplier_profile_id', 'status'])
export class SupplierPortalUser {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplier_profile_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_profile_id' })
  supplier_profile: SupplierProfile;

  @Column({ length: 100 })
  first_name: string;

  @Column({ length: 100 })
  last_name: string;

  @Column({ length: 200 })
  email: string;

  @Column({ length: 50, nullable: true })
  phone: string;

  @Column({ length: 100, nullable: true })
  title: string;

  @Column({ length: 100, nullable: true })
  department: string;

  @Column({
    type: 'simple-enum',
    enum: SupplierPortalUserRole,
    default: SupplierPortalUserRole.VIEWER,
  })
  role: SupplierPortalUserRole;

  @Column({
    type: 'simple-enum',
    enum: SupplierPortalUserStatus,
    default: SupplierPortalUserStatus.INVITED,
  })
  status: SupplierPortalUserStatus;

  @Column({ type: 'simple-json', nullable: true })
  permissions: {
    rfq: { view: boolean; respond: boolean; manage: boolean };
    quotes: { view: boolean; create: boolean; submit: boolean; manage: boolean };
    orders: { view: boolean; acknowledge: boolean; manage: boolean };
    shipments: { view: boolean; create: boolean; update: boolean; manage: boolean };
    invoices: { view: boolean; create: boolean; submit: boolean; manage: boolean };
    payments: { view: boolean; manage: boolean };
    documents: { view: boolean; upload: boolean; manage: boolean };
    analytics: { view: boolean; export: boolean };
    users: { view: boolean; invite: boolean; manage: boolean };
    settings: { view: boolean; manage: boolean };
  };

  @Column({ nullable: true })
  invited_at: Date;

  @Column({ type: 'uuid', nullable: true })
  invited_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'invited_by_id' })
  invited_by: User;

  @Column({ nullable: true })
  activated_at: Date;

  @Column({ nullable: true })
  last_login_at: Date;

  @Column({ nullable: true })
  password_changed_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  preferences: {
    language?: string;
    timezone?: string;
    email_notifications?: boolean;
    push_notifications?: boolean;
    digest_frequency?: 'immediate' | 'daily' | 'weekly';
    theme?: 'light' | 'dark' | 'system';
  };

  @Column({ type: 'simple-json', nullable: true })
  mfa: {
    enabled: boolean;
    method?: 'totp' | 'sms' | 'email';
    secret?: string;
    backup_codes?: string[];
  };

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('supplier_rfqs')
@Index(['organization_id', 'rfq_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'supplier_profile_id'])
@Index(['organization_id', 'published_at'])
export class SupplierRFQ {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100, unique: true })
  rfq_number: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid' })
  supplier_profile_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_profile_id' })
  supplier_profile: SupplierProfile;

  @Column({ type: 'simple-json' })
  line_items: Array<{
    id: string;
    product_id?: string;
    product_name: string;
    description?: string;
    quantity: number;
    uom: string;
    specifications?: Record<string, any>;
    delivery_date?: string;
    delivery_location?: string;
    notes?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  evaluation_criteria: Array<{
    criterion: string;
    weight: number;
    description?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  commercial_terms: {
    payment_terms?: string;
    incoterms?: string;
    currency?: string;
    price_validity_days?: number;
    warranty_requirements?: string;
    penalty_clauses?: string;
  };

  @Column({ nullable: true })
  published_at: Date;

  @Column({ nullable: true })
  response_deadline: Date;

  @Column({
    type: 'simple-enum',
    enum: RFQStatus,
    default: RFQStatus.DRAFT,
  })
  status: RFQStatus;

  @Column({ type: 'simple-json', nullable: true })
  attachments: Array<{
    id: string;
    name: string;
    type: string;
    url: string;
    size: number;
  }>;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('supplier_quotes')
@Index(['organization_id', 'quote_number'], { unique: true })
@Index(['organization_id', 'rfq_id'])
@Index(['organization_id', 'supplier_profile_id'])
@Index(['organization_id', 'status'])
export class SupplierQuote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100, unique: true })
  quote_number: string;

  @Column({ type: 'uuid' })
  rfq_id: string;

  @ManyToOne(() => SupplierRFQ)
  @JoinColumn({ name: 'rfq_id' })
  rfq: SupplierRFQ;

  @Column({ type: 'uuid' })
  supplier_profile_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_profile_id' })
  supplier_profile: SupplierProfile;

  @Column({ type: 'simple-json' })
  line_items: Array<{
    id: string;
    rfq_line_item_id: string;
    product_name: string;
    unit_price: number;
    currency: string;
    quantity: number;
    total_price: number;
    lead_time_days: number;
    delivery_terms?: string;
    notes?: string;
    discount_percentage?: number;
    discount_amount?: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  totals: {
    subtotal: number;
    discounts: number;
    taxes: number;
    shipping: number;
    total: number;
    currency: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  commercial_terms: {
    payment_terms: string;
    incoterms?: string;
    currency: string;
    price_validity_days: number;
    warranty_offered?: string;
    special_conditions?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  technical_compliance: Array<{
    specification: string;
    requirement: string;
    offered: string;
    compliant: boolean;
    notes?: string;
  }>;

  @Column({ nullable: true })
  submitted_at: Date;

  @Column({ nullable: true })
  valid_until: Date;

  @Column({
    type: 'simple-enum',
    enum: QuoteStatus,
    default: QuoteStatus.DRAFT,
  })
  status: QuoteStatus;

  @Column({ type: 'simple-json', nullable: true })
  buyer_feedback: {
    rating?: number;
    comments?: string;
    requested_changes?: Array<{
      line_item_id: string;
      change: string;
      reason: string;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  attachments: Array<{
    id: string;
    name: string;
    type: string;
    url: string;
    size: number;
  }>;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => SupplierPortalUser)
  @JoinColumn({ name: 'created_by_id' })
  created_by: SupplierPortalUser;

  @Column({ type: 'uuid', nullable: true })
  updated_by_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('supplier_order_acknowledgments')
@Index(['organization_id', 'purchase_order_id'])
@Index(['organization_id', 'supplier_profile_id'])
@Index(['organization_id', 'status'])
export class SupplierOrderAcknowledgment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  purchase_order_id: string;

  @ManyToOne(() => PurchaseOrder)
  @JoinColumn({ name: 'purchase_order_id' })
  purchase_order: PurchaseOrder;

  @Column({ type: 'uuid' })
  supplier_profile_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_profile_id' })
  supplier_profile: SupplierProfile;

  @Column({ type: 'simple-json' })
  line_items: Array<{
    po_line_item_id: string;
    product_name: string;
    acknowledged_quantity: number;
    rejected_quantity: number;
    unit_price: number;
    delivery_date: string;
    notes?: string;
    changes?: Array<{
      field: string;
      original_value: any;
      new_value: any;
      reason: string;
    }>;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  header_changes: Array<{
    field: string;
    original_value: any;
    new_value: any;
    reason: string;
  }>;

  @Column({
    type: 'simple-enum',
    enum: OrderAcknowledgmentStatus,
    default: OrderAcknowledgmentStatus.PENDING,
  })
  status: OrderAcknowledgmentStatus;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string;

  @Column({ nullable: true })
  acknowledged_at: Date;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by_id: string;

  @ManyToOne(() => SupplierPortalUser)
  @JoinColumn({ name: 'acknowledged_by_id' })
  acknowledged_by: SupplierPortalUser;

  @Column({ type: 'simple-json', nullable: true })
  attachments: Array<{
    id: string;
    name: string;
    type: string;
    url: string;
    size: number;
  }>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('supplier_shipments')
@Index(['organization_id', 'shipment_number'], { unique: true })
@Index(['organization_id', 'purchase_order_id'])
@Index(['organization_id', 'supplier_profile_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'ship_date'])
export class SupplierShipment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100, unique: true })
  shipment_number: string;

  @Column({ type: 'uuid' })
  purchase_order_id: string;

  @ManyToOne(() => PurchaseOrder)
  @JoinColumn({ name: 'purchase_order_id' })
  purchase_order: PurchaseOrder;

  @Column({ type: 'uuid' })
  supplier_profile_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_profile_id' })
  supplier_profile: SupplierProfile;

  @Column({ type: 'uuid', nullable: true })
  acknowledgment_id: string;

  @ManyToOne(() => SupplierOrderAcknowledgment)
  @JoinColumn({ name: 'acknowledgment_id' })
  acknowledgment: SupplierOrderAcknowledgment;

  @Column({ type: 'simple-json' })
  line_items: Array<{
    po_line_item_id: string;
    product_name: string;
    shipped_quantity: number;
    uom: string;
    lot_numbers?: string[];
    serial_numbers?: string[];
    package_count?: number;
    weight_kg?: number;
    dimensions_cm?: { length: number; width: number; height: number };
  }>;

  @Column({ type: 'simple-json', nullable: true })
  packaging: {
    type: string;
    count: number;
    marks_numbers?: string;
    gross_weight_kg?: number;
    net_weight_kg?: number;
    dimensions_cm?: { length: number; width: number; height: number };
  };

  @Column({ nullable: true })
  ship_date: Date;

  @Column({ nullable: true })
  estimated_delivery_date: Date;

  @Column({ nullable: true })
  actual_delivery_date: Date;

  @Column({
    type: 'simple-enum',
    enum: ShipmentStatus,
    default: ShipmentStatus.PLANNED,
  })
  status: ShipmentStatus;

  @Column({ type: 'simple-json', nullable: true })
  carrier: {
    name: string;
    tracking_number?: string;
    pro_number?: string;
    scac?: string;
    contact_phone?: string;
    contact_email?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  origin: {
    name: string;
    address: string;
    contact_person?: string;
    contact_phone?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  destination: {
    name: string;
    address: string;
    contact_person?: string;
    contact_phone?: string;
    receiving_hours?: string;
    special_instructions?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  documents: Array<{
    type: 'bol' | 'packing_list' | 'certificate_of_origin' | 'certificate_of_analysis' | 'msds' | 'insurance' | 'other';
    name: string;
    url: string;
    uploaded_at: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  tracking_events: Array<{
    timestamp: string;
    location: string;
    status: string;
    description: string;
    latitude?: number;
    longitude?: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  exceptions: Array<{
    type: 'delay' | 'damage' | 'shortage' | 'wrong_items' | 'documentation' | 'other';
    description: string;
    reported_at: string;
    reported_by: string;
    resolution?: string;
    resolved_at?: string;
  }>;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => SupplierPortalUser)
  @JoinColumn({ name: 'created_by_id' })
  created_by: SupplierPortalUser;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('supplier_invoices')
@Index(['organization_id', 'invoice_number'], { unique: true })
@Index(['organization_id', 'purchase_order_id'])
@Index(['organization_id', 'supplier_profile_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'invoice_date'])
@Index(['organization_id', 'due_date'])
export class SupplierInvoice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100, unique: true })
  invoice_number: string;

  @Column({ type: 'uuid', nullable: true })
  purchase_order_id: string;

  @ManyToOne(() => PurchaseOrder)
  @JoinColumn({ name: 'purchase_order_id' })
  purchase_order: PurchaseOrder;

  @Column({ type: 'uuid' })
  supplier_profile_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_profile_id' })
  supplier_profile: SupplierProfile;

  @Column({ type: 'uuid', nullable: true })
  shipment_id: string;

  @ManyToOne(() => SupplierShipment)
  @JoinColumn({ name: 'shipment_id' })
  shipment: SupplierShipment;

  @Column()
  invoice_date: Date;

  @Column()
  due_date: Date;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'simple-json' })
  line_items: Array<{
    id: string;
    po_line_item_id?: string;
    description: string;
    quantity: number;
    uom: string;
    unit_price: number;
    tax_rate: number;
    tax_amount: number;
    discount_percentage?: number;
    discount_amount?: number;
    total_amount: number;
  }>;

  @Column({ type: 'simple-json' })
  totals: {
    subtotal: number;
    discounts: number;
    tax: number;
    total: number;
    currency: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  tax_details: Array<{
    tax_type: string;
    tax_rate: number;
    taxable_amount: number;
    tax_amount: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  payment_terms: {
    terms: string;
    due_date: string;
    early_payment_discount?: {
      percentage: number;
      days: number;
    };
    late_payment_penalty?: {
      percentage: number;
      grace_days: number;
    };
  };

  @Column({
    type: 'simple-enum',
    enum: InvoiceStatus,
    default: InvoiceStatus.DRAFT,
  })
  status: InvoiceStatus;

  @Column({ type: 'simple-json', nullable: true })
  matching_results: {
    po_match: 'full' | 'partial' | 'none' | 'exception';
    receipt_match: 'full' | 'partial' | 'none' | 'exception';
    price_variance: number;
    quantity_variance: number;
    exceptions: Array<{
      type: 'price' | 'quantity' | 'tax' | 'other';
      line_item_id: string;
      expected: any;
      actual: any;
      variance: number;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  buyer_actions: Array<{
    action: 'approved' | 'rejected' | 'disputed' | 'requested_info' | 'scheduled_payment';
    performed_by: string;
    performed_at: string;
    comments?: string;
  }>;

  @Column({ nullable: true })
  submitted_at: Date;

  @Column({ nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string;

  @Column({ type: 'simple-json', nullable: true })
  attachments: Array<{
    id: string;
    name: string;
    type: string;
    url: string;
    size: number;
  }>;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => SupplierPortalUser)
  @JoinColumn({ name: 'created_by_id' })
  created_by: SupplierPortalUser;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('supplier_payments')
@Index(['organization_id', 'payment_number'], { unique: true })
@Index(['organization_id', 'supplier_profile_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'payment_date'])
export class SupplierPayment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100, unique: true })
  payment_number: string;

  @Column({ type: 'uuid' })
  supplier_profile_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_profile_id' })
  supplier_profile: SupplierProfile;

  @Column({ type: 'simple-json' })
  invoice_allocations: Array<{
    invoice_id: string;
    invoice_number: string;
    allocated_amount: number;
    currency: string;
  }>;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  total_amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column()
  payment_date: Date;

  @Column({ type: 'simple-json' })
  payment_method: {
    type: 'bank_transfer' | 'check' | 'card' | 'upi' | 'wallet' | 'other';
    reference?: string;
    bank_details?: Record<string, any>;
  };

  @Column({
    type: 'simple-enum',
    enum: PaymentStatus,
    default: PaymentStatus.PENDING,
  })
  status: PaymentStatus;

  @Column({ nullable: true })
  processed_at: Date;

  @Column({ nullable: true })
  settled_at: Date;

  @Column({ type: 'text', nullable: true })
  failure_reason: string;

  @Column({ type: 'simple-json', nullable: true })
  fees: {
    transaction_fee: number;
    currency_conversion_fee: number;
    total_fees: number;
    currency: string;
  };

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('supplier_documents')
@Index(['organization_id', 'supplier_profile_id'])
@Index(['organization_id', 'document_type'])
@Index(['organization_id', 'status'])
export class SupplierDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplier_profile_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_profile_id' })
  supplier_profile: SupplierProfile;

  @Column({ length: 200 })
  name: string;

  @Column({
    type: 'simple-enum',
    enum: DocumentType,
  })
  document_type: DocumentType;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json' })
  file: {
    url: string;
    size: number;
    mime_type: string;
    checksum: string;
    original_name: string;
  };

  @Column({ nullable: true })
  issued_date: Date;

  @Column({ nullable: true })
  expiry_date: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'varchar', default: 'active' })
  status: 'active' | 'expired' | 'revoked' | 'pending_review';

  @Column({ type: 'simple-json', nullable: true })
  verification: {
    verified: boolean;
    verified_by?: string;
    verified_at?: string;
    verification_notes?: string;
    next_verification_due?: string;
  };

  @Column({ type: 'uuid', nullable: true })
  requested_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'requested_by_id' })
  requested_by: User;

  @Column({ type: 'uuid', nullable: true })
  uploaded_by_id: string;

  @ManyToOne(() => SupplierPortalUser)
  @JoinColumn({ name: 'uploaded_by_id' })
  uploaded_by: SupplierPortalUser;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('supplier_performance_reviews')
@Index(['organization_id', 'supplier_profile_id'])
@Index(['organization_id', 'period_start', 'period_end'])
@Index(['organization_id', 'status'])
export class SupplierPerformanceReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplier_profile_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_profile_id' })
  supplier_profile: SupplierProfile;

  @Column({ length: 50 })
  period: string; // e.g., 'Q1-2024', 'H1-2024', '2024'

  @Column()
  period_start: Date;

  @Column()
  period_end: Date;

  @Column({ type: 'simple-json' })
  scores: {
    on_time_delivery: number; // 0-100
    quality: number;
    responsiveness: number;
    cost_competitiveness: number;
    compliance: number;
    innovation: number;
    overall: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  metrics: {
    total_orders: number;
    on_time_orders: number;
    defect_rate: number;
    return_rate: number;
    lead_time_avg_days: number;
    fill_rate: number;
    invoice_accuracy: number;
    dispute_count: number;
    resolution_time_avg_days: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  qualitative_feedback: {
    strengths: string[];
    areas_for_improvement: string[];
    strategic_alignment: string;
    risk_assessment: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  action_items: Array<{
    id: string;
    description: string;
    owner: string;
    due_date: string;
    status: 'open' | 'in_progress' | 'completed' | 'overdue';
    priority: 'low' | 'medium' | 'high' | 'critical';
  }>;

  @Column({ type: 'varchar', default: 'draft' })
  status: 'draft' | 'shared' | 'acknowledged' | 'completed';

  @Column({ nullable: true })
  reviewed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewed_by: User;

  @Column({ nullable: true })
  acknowledged_at: Date;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by_id: string;

  @ManyToOne(() => SupplierPortalUser)
  @JoinColumn({ name: 'acknowledged_by_id' })
  acknowledged_by: SupplierPortalUser;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('supplier_portal_notifications')
@Index(['organization_id', 'supplier_profile_id', 'recipient_user_id'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'read_at'])
export class SupplierPortalNotification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplier_profile_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_profile_id' })
  supplier_profile: SupplierProfile;

  @Column({ type: 'uuid', nullable: true })
  recipient_user_id: string;

  @ManyToOne(() => SupplierPortalUser)
  @JoinColumn({ name: 'recipient_user_id' })
  recipient_user: SupplierPortalUser;

  @Column({
    type: 'simple-enum',
    enum: NotificationType,
  })
  type: NotificationType;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'simple-json', nullable: true })
  data: Record<string, any>;

  @Column({ nullable: true })
  read_at: Date;

  @Column({ default: false })
  emailed: boolean;

  @Column({ nullable: true })
  emailed_at: Date;

  @Column({ default: false })
  pushed: boolean;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('supplier_portal_analytics')
@Index(['organization_id', 'supplier_profile_id', 'date'])
@Index(['organization_id', 'date'])
export class SupplierPortalAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplier_profile_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_profile_id' })
  supplier_profile: SupplierProfile;

  @Column({ type: Date })
  date: Date;

  @Column({ type: 'int', default: 0 })
  rfqs_received: number;

  @Column({ type: 'int', default: 0 })
  quotes_submitted: number;

  @Column({ type: 'int', default: 0 })
  quotes_accepted: number;

  @Column({ type: 'int', default: 0 })
  orders_received: number;

  @Column({ type: 'int', default: 0 })
  orders_acknowledged: number;

  @Column({ type: 'decimal', precision: 20, scale: 2, default: 0 })
  order_value: number;

  @Column({ type: 'int', default: 0 })
  shipments_created: number;

  @Column({ type: 'int', default: 0 })
  shipments_delivered: number;

  @Column({ type: 'int', default: 0 })
  invoices_submitted: number;

  @Column({ type: 'decimal', precision: 20, scale: 2, default: 0 })
  invoice_value: number;

  @Column({ type: 'int', default: 0 })
  payments_received: number;

  @Column({ type: 'decimal', precision: 20, scale: 2, default: 0 })
  payment_value: number;

  @Column({ type: 'int', default: 0 })
  documents_uploaded: number;

  @Column({ type: 'int', default: 0 })
  logins: number;

  @Column({ type: 'int', default: 0 })
  active_users: number;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('supplier_portal_settings')
@Index(['organization_id', 'supplier_profile_id'], { unique: true })
export class SupplierPortalSettings {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplier_profile_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_profile_id' })
  supplier_profile: SupplierProfile;

  @Column({ type: 'simple-json', default: '{}' })
  branding: {
    logo_url?: string;
    primary_color?: string;
    secondary_color?: string;
    favicon_url?: string;
    custom_css?: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  features: {
    rfq_enabled: boolean;
    quotes_enabled: boolean;
    orders_enabled: boolean;
    shipments_enabled: boolean;
    invoices_enabled: boolean;
    payments_enabled: boolean;
    documents_enabled: boolean;
    analytics_enabled: boolean;
    performance_reviews_enabled: boolean;
    chat_enabled: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  workflows: {
    rfq_auto_assign: boolean;
    quote_approval_required: boolean;
    order_acknowledgment_required: boolean;
    shipment_notification_enabled: boolean;
    invoice_auto_match: boolean;
    payment_notification_enabled: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  notifications: {
    email_enabled: boolean;
    push_enabled: boolean;
    sms_enabled: boolean;
    digest_frequency: 'immediate' | 'daily' | 'weekly';
    events: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  integrations: {
    erp_sync_enabled: boolean;
    edi_enabled: boolean;
    api_access_enabled: boolean;
    webhook_urls: string[];
  };

  @Column({ type: 'uuid', nullable: true })
  updated_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by_id' })
  updated_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
