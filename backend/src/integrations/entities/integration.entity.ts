import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const INTEGRATION_CATEGORIES = [
  'accounting',
  'erp',
  'crm',
  'logistics',
  'payments',
  'custom',
] as const;

export type IntegrationCategory = (typeof INTEGRATION_CATEGORIES)[number];

export const INTEGRATION_DIRECTIONS = ['outbound', 'inbound', 'bidirectional'] as const;

export type IntegrationDirection = (typeof INTEGRATION_DIRECTIONS)[number];

export const CONNECTION_STATUSES = ['active', 'paused', 'error'] as const;

export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number];

/** One connector in the catalog. `credential_fields` describe what to collect. */
export interface ConnectorDefinition {
  key: string;
  name: string;
  category: IntegrationCategory;
  direction: IntegrationDirection;
  description: string;
  /** Field keys collected from the user, encrypted at rest, never echoed. */
  credential_fields: Array<{ key: string; label: string; secret: boolean; required: boolean }>;
  /** Non-secret settings collected alongside credentials. */
  settings_fields: Array<{ key: string; label: string; placeholder?: string }>;
  /** Whether this connector pushes to a user-supplied endpoint (SSRF rules apply). */
  endpoint_based: boolean;
  docs_url?: string;
}

export const INTEGRATION_CONNECTORS: readonly ConnectorDefinition[] = [
  {
    key: 'tally',
    name: 'Tally ERP 9 / Tally Prime',
    category: 'accounting',
    direction: 'bidirectional',
    description:
      'Push purchase orders, receipts and supplier invoices to Tally as vouchers, and pull ledger balances back.',
    credential_fields: [
      { key: 'host', label: 'Tally host (host:port)', secret: false, required: true },
      { key: 'license_serial', label: 'Licence serial (optional)', secret: true, required: false },
    ],
    settings_fields: [
      { key: 'company_name', label: 'Tally company name', placeholder: 'Acme Manufacturing Pvt Ltd' },
      { key: 'ledger_purchase', label: 'Purchase ledger', placeholder: 'Purchase - 31' },
    ],
    endpoint_based: false,
  },
  {
    key: 'zoho_books',
    name: 'Zoho Books',
    category: 'accounting',
    direction: 'bidirectional',
    description: 'Sync bills, vendor payments and contact records with Zoho Books.',
    credential_fields: [
      { key: 'client_id', label: 'OAuth client ID', secret: false, required: true },
      { key: 'client_secret', label: 'OAuth client secret', secret: true, required: true },
      { key: 'refresh_token', label: 'Refresh token', secret: true, required: true },
      { key: 'organization_id', label: 'Zoho organization ID', secret: false, required: true },
    ],
    settings_fields: [
      { key: 'region', label: 'Data centre (com / in / eu)', placeholder: 'in' },
    ],
    endpoint_based: false,
  },
  {
    key: 'quickbooks',
    name: 'QuickBooks Online',
    category: 'accounting',
    direction: 'outbound',
    description: 'Create bills and vendor credits in QuickBooks from settled invoices.',
    credential_fields: [
      { key: 'realm_id', label: 'Realm (company) ID', secret: false, required: true },
      { key: 'client_id', label: 'OAuth client ID', secret: false, required: true },
      { key: 'client_secret', label: 'OAuth client secret', secret: true, required: true },
      { key: 'refresh_token', label: 'Refresh token', secret: true, required: true },
    ],
    settings_fields: [{ key: 'expense_account', label: 'Expense account ID', placeholder: '42' }],
    endpoint_based: false,
  },
  {
    key: 'busy',
    name: 'Busy Accounting',
    category: 'accounting',
    direction: 'outbound',
    description: 'Export purchase vouchers to Busy via its import format.',
    credential_fields: [
      { key: 'database_path', label: 'Busy database folder', secret: false, required: true },
    ],
    settings_fields: [{ key: 'voucher_type', label: 'Voucher type', placeholder: 'Purchase' }],
    endpoint_based: false,
  },
  {
    key: 'sap_business_one',
    name: 'SAP Business One',
    category: 'erp',
    direction: 'bidirectional',
    description: 'Service-layer sync of purchase orders, goods receipts and business partners.',
    credential_fields: [
      { key: 'service_layer_url', label: 'Service Layer URL', secret: false, required: true },
      { key: 'username', label: 'B1 service layer user', secret: false, required: true },
      { key: 'password', label: 'Password', secret: true, required: true },
      { key: 'company_db', label: 'Company database', secret: false, required: true },
    ],
    settings_fields: [
      { key: 'price_list', label: 'Price list', placeholder: '1' },
      { key: 'warehouse_code', label: 'Default warehouse code', placeholder: 'WH01' },
    ],
    endpoint_based: true,
  },
  {
    key: 'zoho_crm',
    name: 'Zoho CRM',
    category: 'crm',
    direction: 'outbound',
    description: 'Create deals and accounts in Zoho CRM from qualified opportunities.',
    credential_fields: [
      { key: 'client_id', label: 'OAuth client ID', secret: false, required: true },
      { key: 'client_secret', label: 'OAuth client secret', secret: true, required: true },
      { key: 'refresh_token', label: 'Refresh token', secret: true, required: true },
    ],
    settings_fields: [{ key: 'region', label: 'Data centre (com / in / eu)', placeholder: 'in' }],
    endpoint_based: false,
  },
  {
    key: 'delhivery',
    name: 'Delhivery Logistics',
    category: 'logistics',
    direction: 'outbound',
    description: 'Book shipments, fetch labels and pull tracking milestones from Delhivery.',
    credential_fields: [
      { key: 'api_token', label: 'API token', secret: true, required: true },
      { key: 'warehouse_code', label: 'Warehouse code (optional)', secret: false, required: false },
    ],
    settings_fields: [{ key: 'pickup_location', label: 'Pickup location name', placeholder: 'HQ' }],
    endpoint_based: false,
  },
  {
    key: 'custom_rest',
    name: 'Custom REST endpoint',
    category: 'custom',
    direction: 'outbound',
    description:
      'POST a signed JSON digest of workspace events to your own HTTPS endpoint. Payloads are HMAC-signed with the connection secret.',
    credential_fields: [
      { key: 'endpoint_url', label: 'HTTPS endpoint URL', secret: false, required: true },
      { key: 'bearer_token', label: 'Bearer token (optional)', secret: true, required: false },
    ],
    settings_fields: [{ key: 'digest_interval_minutes', label: 'Digest interval (minutes)', placeholder: '15' }],
    endpoint_based: true,
  },
];

export const CONNECTOR_KEYS = new Set(INTEGRATION_CONNECTORS.map((c) => c.key));

@Entity('integration_connections')
@Check(
  'CHK_integration_conn_category',
  "category IN ('accounting','erp','crm','logistics','payments','custom')",
)
@Check('CHK_integration_conn_direction', "direction IN ('outbound','inbound','bidirectional')")
@Check('CHK_integration_conn_status', "status IN ('active','paused','error')")
@Index('UQ_integration_connection_key', ['organization_id', 'connector_key', 'name'], {
  unique: true,
})
@Index('IDX_integration_conns_org_status', ['organization_id', 'status', 'created_at'])
@Index(
  'IDX_integration_sched_due',
  ['last_run_at', 'created_at'],
  {
    where: `"auto_sync" = true AND "status" = 'active' AND "connector_key" = 'custom_rest'`,
  },
)
export class IntegrationConnection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  connector_key: string;

  @Column({ length: 160 })
  name: string;

  @Column({ type: 'varchar', length: 24, default: 'custom' })
  category: IntegrationCategory;

  @Column({ type: 'varchar', length: 16, default: 'outbound' })
  direction: IntegrationDirection;

  @Column({ type: 'varchar', length: 16, default: 'active' })
  status: ConnectionStatus;

  /** Non-secret settings echoed back to the client. */
  @Column({ type: 'simple-json', default: '{}' })
  settings: Record<string, string>;

  /** AES-256-GCM encrypted JSON of credential fields; never selected or echoed. */
  @Column({ type: 'text', default: '', select: false })
  credentials_encrypted: string;

  /** HMAC key used for outbound custom REST payloads; revealed only on creation/rotation. */
  @Column({ type: 'text', default: '', select: false })
  signing_secret_encrypted: string;

  @Column({ length: 24, default: '' })
  signing_secret_preview: string;

  /** First/last characters of the first credential field for identification. */
  @Column({ length: 24, default: '' })
  credential_preview: string;

  @Column({ default: false })
  auto_sync: boolean;

  @Column('uuid', { nullable: true })
  last_run_id: string | null;

  @Column({ nullable: true })
  last_run_at: Date | null;

  @Column({ type: 'text', nullable: true })
  last_error: string | null;

  @Column({ default: 0 })
  failure_count: number;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ length: 200, default: '' })
  created_by_name: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export const RUN_TYPES = ['test', 'manual', 'scheduled'] as const;
export type IntegrationRunType = (typeof RUN_TYPES)[number];

export const RUN_STATUSES = ['running', 'succeeded', 'failed'] as const;
export type IntegrationRunStatus = (typeof RUN_STATUSES)[number];

@Entity('integration_sync_runs')
@Check('CHK_integration_run_type', "run_type IN ('test','manual','scheduled')")
@Check('CHK_integration_run_status', "status IN ('running','succeeded','failed')")
@Index('IDX_integration_runs_conn', ['organization_id', 'connection_id', 'created_at'])
export class IntegrationSyncRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  connection_id: string;

  @Column({ length: 160 })
  connection_name: string;

  @Column({ type: 'varchar', length: 24, default: 'manual' })
  run_type: IntegrationRunType;

  @Column({ type: 'varchar', length: 16, default: 'running' })
  status: IntegrationRunStatus;

  @Column({ type: 'varchar', length: 16, default: 'outbound' })
  direction: IntegrationDirection;

  @Column({ type: 'int', default: 0 })
  records_processed: number;

  @Column({ type: 'int', default: 0 })
  records_failed: number;

  @Column({ type: 'int', nullable: true })
  http_status: number | null;

  @Column({ type: 'int', nullable: true })
  duration_ms: number | null;

  @Column({ type: 'text', nullable: true })
  error_summary: string | null;

  @Column('uuid', { nullable: true })
  initiated_by: string | null;

  @Column({ length: 200, default: '' })
  initiated_by_name: string;

  @CreateDateColumn()
  created_at: Date;
}
