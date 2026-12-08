// ============================================================
// Shared Types & Enums
// ============================================================

export enum UserRole {
  OWNER = 'owner',
  PLATFORM_ADMIN = 'platform_admin',
  PLATFORM_OPERATIONS = 'platform_operations',
  PLATFORM_SUPPORT = 'platform_support',
  PLATFORM_FINANCE = 'platform_finance',
  PLATFORM_AUDITOR = 'platform_auditor',
  PLATFORM_VIEWER = 'platform_viewer',
  /** Legacy role name; existing tokens and records remain accepted during migration. */
  SUPER_ADMIN = 'super_admin',
  WORKSPACE_OWNER = 'workspace_owner',
  ORG_ADMIN = 'org_admin',
  PROCUREMENT_MANAGER = 'procurement_manager',
  APPROVER = 'approver',
  FINANCE_VIEWER = 'finance_viewer',
  PRODUCT_DESIGNER = 'product_designer',
  /** Owns carbon accounting, ESG disclosure and sustainability reporting. */
  ESG_MANAGER = 'esg_manager',
  /** Advanced Planning specialist - MRP, Scheduling, Capacity Planning */
  PLANNER = 'planner',
  VIEWER = 'viewer',
  /** Supply Chain Operations Manager */
  SCM_OPERATIONS = 'scm_operations',
  /** Procurement Policy Administrator */
  PROCUREMENT_POLICY_ADMIN = 'procurement_policy_admin',
  /** Contract Lifecycle Manager */
  CONTRACT_MANAGER = 'contract_manager',
  /** Owns third-party due diligence, monitoring events and remediation plans. */
  THIRD_PARTY_RISK_MANAGER = 'third_party_risk_manager',
  /** Owns continuity plans, business impact analyses and exercise programmes. */
  BUSINESS_CONTINUITY_MANAGER = 'business_continuity_manager',
  /** Runs payroll cycles, adjustments, payslips and statutory reporting. */
  PAYROLL_MANAGER = 'payroll_manager',
  /** Owns budgets, rolling forecasts, scenarios and variance analysis. */
  FPNA_ANALYST = 'fpna_analyst',
  /** Publishes, prices and governs data products in the marketplace. */
  DATA_PRODUCT_OWNER = 'data_product_owner',
  /** Runs AI red team campaigns and triages model security findings. */
  AI_SECURITY_ANALYST = 'ai_security_analyst',
  /** Owns cloud spend, budgets, optimisation recommendations and commitments. */
  CLOUD_FINOPS_MANAGER = 'cloud_finops_manager',
  /**
   * Operations Manager for plant/warehouse execution surfaces. Alias of
   * SCM_OPERATIONS kept for call sites already using the shorter name.
   */
  OPERATIONS_MANAGER = 'operations_manager',
  /** Business-process owner accountable for process-mining insights. */
  PROCESS_OWNER = 'process_owner',
  /** Domain/enterprise role aliases used across workspace modules. */
  ADMIN = 'admin',
  SYSTEM_ADMIN = 'system_admin',
  MANAGER = 'manager',
  USER = 'user',
  ANALYST = 'analyst',
  CUSTOMER_SUCCESS_MANAGER = 'customer_success_manager',
  AI_ADMIN = 'ai_admin',
  DATA_SCIENTIST = 'data_scientist',
  DATA_STEWARD = 'data_steward',
  DATA_ENGINEER = 'data_engineer',
  ML_ENGINEER = 'ml_engineer',
  LEGAL_COUNSEL = 'legal_counsel',
  DEVELOPER = 'developer',
  FINANCE_MANAGER = 'finance_manager',
  INFRA_ADMIN = 'infra_admin',
  LOGISTICS_MANAGER = 'logistics_manager',
  PARTICIPANT_NODE = 'participant_node',
  SECURITY_ADMIN = 'security_admin',
  SUPPLY_CHAIN_MANAGER = 'supply_chain_manager',
  SYSTEM = 'system',
}

export enum OrganizationType {
  BUYER = 'Buyer',
  SUPPLIER = 'Supplier',
  MANUFACTURER = 'Manufacturer',
  DISTRIBUTOR = 'Distributor',
  EXPORTER = 'Exporter',
  IMPORTER = 'Importer',
  SERVICE_PROVIDER = 'ServiceProvider',
  LOGISTICS_PARTNER = 'LogisticsPartner',
  WAREHOUSE_OPERATOR = 'WarehouseOperator',
}

export enum OrganizationStatus {
  DRAFT = 'draft',
  PENDING_VERIFICATION = 'pending_verification',
  VERIFIED = 'verified',
  SUSPENDED = 'suspended',
  BLOCKED = 'blocked',
  DEACTIVATED = 'deactivated',
}

export enum SupplierVerificationStatus {
  UNVERIFIED = 'unverified',
  PENDING = 'pending',
  VERIFIED = 'verified',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  UNDER_REVIEW = 'under_review',
}

export enum BlueprintStatus {
  DRAFT = 'draft',
  IN_REVIEW = 'in_review',
  APPROVED = 'approved',
  REVISED = 'revised',
  ARCHIVED = 'archived',
  CANCELLED = 'cancelled',
}

export enum RFQStatus {
  DRAFT = 'draft',
  OPEN = 'open',
  SENT = 'sent',
  PARTIALLY_RESPONDED = 'partially_responded',
  FULLY_RESPONDED = 'fully_responded',
  CLOSED = 'closed',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
}

export enum QuoteStatus {
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  SHORTLISTED = 'shortlisted',
  NEGOTIATING = 'negotiating',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  WITHDRAWN = 'withdrawn',
}

export enum ApprovalStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  NEEDS_REVISION = 'needs_revision',
  ESCALATED = 'escalated',
  AUTO_APPROVED = 'auto_approved',
}

export enum ApprovalAction {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  SUBMIT = 'submit',
  CONFIRM = 'confirm',
  CANCEL = 'cancel',
}

export enum POStatus {
  DRAFT = 'draft',
  ISSUED = 'issued',
  CONFIRMED = 'confirmed',
  PARTIALLY_SHIPPED = 'partially_shipped',
  SHIPPED = 'shipped',
  RECEIVED = 'received',
  INSPECTED = 'inspected',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  CANCELLED = 'cancelled',
  RETURNED = 'returned',
}

export enum SupplierRole {
  PRIMARY = 'primary',
  BACKUP = 'backup',
  ALTERNATE = 'alternate',
  PREFERRED = 'preferred',
  BLOCKED = 'blocked',
}

export enum DocumentType {
  GST_CERTIFICATE = 'gst_certificate',
  PAN_CARD = 'pan_card',
  CIN = 'cin',
  IEC = 'iec',
  MSME = 'msme',
  ISO_CERTIFICATE = 'iso_certificate',
  BIS_CERTIFICATE = 'bis_certificate',
  NDA = 'nda',
  MOU = 'mou',
  QUOTATION = 'quotation',
  INVOICE = 'invoice',
  PACKING_LIST = 'packing_list',
  DELIVERY_CHALLAN = 'delivery_challan',
  TECHNICAL_DATASHEET = 'technical_datasheet',
  COMPLIANCE_CHECKLIST = 'compliance_checklist',
  BILL_OF_LADING = 'bill_of_lading',
  INSPECTION_CERTIFICATE = 'inspection_certificate',
  TEST_REPORT = 'test_report',
  WARRANTY = 'warranty',
  CATALOG_PDF = 'catalog_pdf',
  OTHER = 'other',
}

export enum NotificationType {
  RFQ_CREATED = 'rfq_created',
  QUOTE_SUBMITTED = 'quote_submitted',
  QUOTE_UPDATED = 'quote_updated',
  APPROVAL_REQUESTED = 'approval_requested',
  APPROVAL_DECIDED = 'approval_decided',
  PO_ISSUED = 'po_issued',
  PO_UPDATED = 'po_updated',
  ORDER_SHIPPED = 'order_shipped',
  ORDER_DELIVERED = 'order_delivered',
  SUPPLIER_VERIFIED = 'supplier_verified',
  PRICE_ALERT = 'price_alert',
  SYSTEM_ALERT = 'system_alert',
  MENTION = 'mention',
  TASK_ASSIGNED = 'task_assigned',
}

export enum NotificationPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
}

export enum NotificationStatus {
  UNREAD = 'unread',
  READ = 'read',
  ARCHIVED = 'archived',
}

export enum ChannelType {
  DIRECT = 'direct',
  GROUP = 'group',
  PROJECT = 'project',
  SUPPLIER = 'supplier',
  RFQ_THREAD = 'rfq_thread',
  ORDER_THREAD = 'order_thread',
}

export enum ShipmentStatus {
  CREATED = 'created',
  PICKED_UP = 'picked_up',
  IN_TRANSIT = 'in_transit',
  AT_CUSTOMS = 'at_customs',
  OUT_FOR_DELIVERY = 'out_for_delivery',
  DELIVERED = 'delivered',
  DELAYED = 'delayed',
  RETURNED = 'returned',
  CANCELLED = 'cancelled',
  LOST = 'lost',
}

export enum InventoryStatus {
  IN_STOCK = 'in_stock',
  LOW_STOCK = 'low_stock',
  OUT_OF_STOCK = 'out_of_stock',
  RESERVED = 'reserved',
  DAMAGED = 'damaged',
  IN_TRANSIT = 'in_transit',
}

export enum PaymentStatus {
  PENDING = 'pending',
  PARTIAL = 'partial',
  PAID = 'paid',
  OVERDUE = 'overdue',
  REFUNDED = 'refunded',
  CANCELLED = 'cancelled',
  FAILED = 'failed',
}

export enum PaymentMethod {
  WIRE_TRANSFER = 'wire_transfer',
  LETTER_OF_CREDIT = 'letter_of_credit',
  BANK_GUARANTEE = 'bank_guarantee',
  NET_30 = 'net_30',
  NET_60 = 'net_60',
  NET_90 = 'net_90',
  ESCROW = 'escrow',
}

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum DisputeStatus {
  OPEN = 'open',
  UNDER_REVIEW = 'under_review',
  RESOLVED = 'resolved',
  ESCALATED = 'escalated',
  CLOSED = 'closed',
}

export enum LeadSource {
  DIRECT = 'direct',
  SEARCH = 'search',
  MARKETPLACE = 'marketplace',
  REFERRAL = 'referral',
  ADVERTISEMENT = 'advertisement',
  PARTNER = 'partner',
  TRADE_SHOW = 'trade_show',
}

export enum GeoEntityType {
  COUNTRY = 'country',
  STATE = 'state',
  DISTRICT = 'district',
  CITY = 'city',
  AREA = 'area',
  PIN_CODE = 'pin_code',
  PARCEL = 'parcel',
}

export enum AddressType {
  HEADQUARTERS = 'headquarters',
  BRANCH = 'branch',
  WAREHOUSE = 'warehouse',
  FACTORY = 'factory',
  REGISTERED = 'registered',
  BILLING = 'billing',
  SHIPPING = 'shipping',
}

export enum ContactType {
  DIRECTOR = 'director',
  CEO = 'ceo',
  CFO = 'cfo',
  CTO = 'cto',
  PROCUREMENT_HEAD = 'procurement_head',
  SALES_HEAD = 'sales_head',
  OPERATIONS = 'operations',
  OTHER = 'other',
}

export enum CertificationType {
  ISO_9001 = 'iso_9001',
  ISO_14001 = 'iso_14001',
  ISO_45001 = 'iso_45001',
  ISO_27001 = 'iso_27001',
  BIS = 'bis',
  AGMARK = 'agmark',
  FSSAI = 'fssai',
  CE_MARKING = 'ce_marking',
  UL_CERTIFICATION = 'ul_certification',
  CUSTOM = 'custom',
}

export enum CompanyType {
  SOLE_PROPRIETORSHIP = 'sole_proprietorship',
  PARTNERSHIP = 'partnership',
  PRIVATE_LIMITED = 'private_limited',
  PUBLIC_LIMITED = 'public_limited',
  LLP = 'llp',
  OPC = 'opc',
  TRUST = 'trust',
  SOCIETY = 'society',
  OTHER = 'other',
}

export enum RevenueRange {
  BELOW_1_CR = 'below_1_cr',
  BETWEEN_1_5_CR = 'between_1_5_cr',
  BETWEEN_5_10_CR = 'between_5_10_cr',
  BETWEEN_10_25_CR = 'between_10_25_cr',
  BETWEEN_25_50_CR = 'between_25_50_cr',
  BETWEEN_50_100_CR = 'between_50_100_cr',
  ABOVE_100_CR = 'above_100_cr',
}

export enum EmployeeCountRange {
  BELOW_10 = 'below_10',
  BETWEEN_10_50 = 'between_10_50',
  BETWEEN_50_200 = 'between_50_200',
  BETWEEN_200_500 = 'between_200_500',
  BETWEEN_500_1000 = 'between_500_1000',
  ABOVE_1000 = 'above_1000',
}

export enum ManufacturingCapability {
  CONTRACT_MANUFACTURING = 'contract_manufacturing',
  JOB_WORK = 'job_work',
  OEM = 'oem',
  ODM = 'odm',
  DESIGN_AND_MANUFACTURE = 'design_and_manufacture',
  ASSEMBLY_ONLY = 'assembly_only',
}

export enum DeliveryCapability {
  PICKUP = 'pickup',
  PAN_INDIA = 'pan_india',
  INTERNATIONAL = 'international',
  EXPORT_ONLY = 'export_only',
  DOMESTIC_ONLY = 'domestic_only',
}

export enum VerificationStatus {
  UNVERIFIED = 'unverified',
  PENDING = 'pending',
  IN_REVIEW = 'in_review',
  VERIFIED = 'verified',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
}

export enum LandUsageType {
  AGRICULTURAL = 'agricultural',
  RESIDENTIAL = 'residential',
  COMMERCIAL = 'commercial',
  INDUSTRIAL = 'industrial',
  MIXED_USE = 'mixed_use',
  SPECIAL_ECONOMIC_ZONE = 'special_economic_zone',
}

export enum WorkflowStepType {
  SERIAL = 'serial',
  PARALLEL = 'parallel',
  CONDITIONAL = 'conditional',
}

export enum TaskStatus {
  TODO = 'todo',
  IN_PROGRESS = 'in_progress',
  BLOCKED = 'blocked',
  DONE = 'done',
  OVERDUE = 'overdue',
}

export enum ProjectStatus {
  PLANNING = 'planning',
  IN_PROGRESS = 'in_progress',
  ON_HOLD = 'on_hold',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

// ============================================================
// Pagination & Sorting Types
// ============================================================

export interface PaginationParams {
  page: number;
  limit: number;
  offset: number;
}

export interface SortParams {
  field: string;
  direction: 'ASC' | 'DESC';
}

export interface FilterOperators {
  eq?: any;
  ne?: any;
  gt?: any;
  gte?: any;
  lt?: any;
  lte?: any;
  in?: any[];
  not_in?: any[];
  like?: string;
  between?: [any, any];
  is_null?: boolean;
}

export interface PaginatedResult<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

// ============================================================
// Core Entity Interface
// ============================================================

export interface BaseEntity {
  id: string;
  created_at: Date;
  updated_at: Date;
}

export interface AuditableEntity extends BaseEntity {
  created_by: string;
  updated_by: string;
}

export interface SoftDeletableEntity extends AuditableEntity {
  deleted_at: Date | null;
  deleted_by: string | null;
  is_deleted: boolean;
}

// Common fields for all entities
export const defaultBaseColumns = {
  id: { type: 'uuid', primary: true, generated: 'uuid' },
  created_at: {
    default: () => 'CURRENT_TIMESTAMP',
    createDate: true,
  },
  updated_at: {
    default: () => 'CURRENT_TIMESTAMP',
    updateDate: true,
  },
};

export const auditableColumns = {
  ...defaultBaseColumns,
  created_by: { type: 'uuid', nullable: true },
  updated_by: { type: 'uuid', nullable: true },
};

// Branded types for IDs
export type UserId = string & { readonly __brand: 'UserId' };
export type OrgId = string & { readonly __brand: 'OrgId' };
export type ProductId = string & { readonly __brand: 'ProductId' };

// Status discriminated unions
