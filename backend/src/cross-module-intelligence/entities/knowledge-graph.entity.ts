import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum GraphNodeType {
  // Business entities
  ORGANIZATION = 'organization',
  USER = 'user',
  SUPPLIER = 'supplier',
  CUSTOMER = 'customer',
  PRODUCT = 'product',
  CATEGORY = 'category',
  BRAND = 'brand',
  WAREHOUSE = 'warehouse',
  LOCATION = 'location',
  CONTRACT = 'contract',
  PURCHASE_ORDER = 'purchase_order',
  INVOICE = 'invoice',
  PAYMENT = 'payment',
  SHIPMENT = 'shipment',
  RECEIPT = 'receipt',
  INVENTORY_ITEM = 'inventory_item',
  LOT = 'lot',
  BOM = 'bom',
  BLUEPRINT = 'blueprint',
  RFX = 'rfx',
  QUOTE = 'quote',
  NCR = 'ncr',
  CAPA = 'capa',
  INSPECTION = 'inspection',
  RATE_CONTRACT = 'rate_contract',
  BUDGET = 'budget',
  COST_CENTER = 'cost_center',
  ASSET = 'asset',
  EQUIPMENT = 'equipment',
  WORK_ORDER = 'work_order',
  PROJECT = 'project',
  TASK = 'task',
  CAMPAIGN = 'campaign',
  LEAD = 'lead',
  OPPORTUNITY = 'opportunity',
  DEAL = 'deal',
  CONTRACT_CLAUSE = 'contract_clause',
  REGULATION = 'regulation',
  CERTIFICATION = 'certification',
  POLICY = 'policy',
  RISK = 'risk',
  INCIDENT = 'incident',
  VULNERABILITY = 'vulnerability',
  AUDIT = 'audit',
  FINDING = 'finding',
  DOCUMENT = 'document',
  KNOWLEDGE_ARTICLE = 'knowledge_article',
  TRAINING_COURSE = 'training_course',
  CERTIFICATE = 'certificate',
  EMPLOYEE = 'employee',
  TEAM = 'team',
  DEPARTMENT = 'department',
  ROLE = 'role',
  PERMISSION = 'permission',
  FEATURE_FLAG = 'feature_flag',
  EXPERIMENT = 'experiment',
  INTEGRATION = 'integration',
  WEBHOOK = 'webhook',
  API_ENDPOINT = 'api_endpoint',
  WORKFLOW = 'workflow',
  AUTOMATION_RULE = 'automation_rule',
  AI_MODEL = 'ai_model',
  PREDICTION = 'prediction',
  ANOMALY = 'anomaly',
  RECOMMENDATION = 'recommendation',
  SIGNAL = 'signal',
  CORRELATION = 'correlation',
  INSIGHT = 'insight',
  SCENARIO = 'scenario',
  SIMULATION = 'simulation',
  OPTIMIZATION_JOB = 'optimization_job',
  METRIC = 'metric',
  KPI = 'kpi',
  DASHBOARD = 'dashboard',
  REPORT = 'report',
  ALERT = 'alert',
  NOTIFICATION = 'notification',
  CHAT_THREAD = 'chat_thread',
  MESSAGE = 'message',
  EVENT = 'event',
  TIME_SERIES = 'time_series',
  GEOGRAPHY = 'geography',
  CURRENCY = 'currency',
  UNIT_OF_MEASURE = 'unit_of_measure',
  TAX_JURISDICTION = 'tax_jurisdiction',
  CUSTOMS_CODE = 'customs_code',
  INCOTERM = 'incoterm',
  PAYMENT_TERM = 'payment_term',
  SHIPPING_TERM = 'shipping_term',
  CARRIER = 'carrier',
  FREIGHT_LANE = 'freight_lane',
  PORT = 'port',
  FREE_TRADE_ZONE = 'free_trade_zone',
  BLOCKCHAIN_ADDRESS = 'blockchain_address',
  SMART_CONTRACT = 'smart_contract',
  TOKEN = 'token',
  DIGITAL_TWIN = 'digital_twin',
  IOT_DEVICE = 'iot_device',
  SENSOR = 'sensor',
  TELEMETRY = 'telemetry',
  EDI_PARTNER = 'edi_partner',
  EDI_TRANSACTION = 'edi_transaction',
  PUNCHOUT_SESSION = 'punchout_session',
  PCARD = 'pcard',
  PCARD_TRANSACTION = 'pcard_transaction',
  EXPENSE = 'expense',
  EXPENSE_REPORT = 'expense_report',
  TRAVEL_REQUEST = 'travel_request',
  TIME_ENTRY = 'time_entry',
  PAYSLIP = 'payslip',
  PAYROLL_PERIOD = 'payroll_period',
  LEAVE_REQUEST = 'leave_request',
  SHIFT = 'shift',
  SCHEDULE = 'schedule',
  CALENDAR_EVENT = 'calendar_event',
  MEETING = 'meeting',
  RECORDING = 'recording',
  TRANSCRIPT = 'transcript',
  ACTION_ITEM = 'action_item',
  DECISION = 'decision',
  VOTE = 'vote',
  SURVEY = 'survey',
  RESPONSE = 'response',
  FEEDBACK = 'feedback',
  REVIEW = 'review',
  RATING = 'rating',
  COMMENT = 'comment',
  ATTACHMENT = 'attachment',
  VERSION = 'version',
  CHANGE_LOG = 'change_log',
  AUDIT_LOG = 'audit_log',
  ACTIVITY_EVENT = 'activity_event',
  PLATFORM_BROADCAST = 'platform_broadcast',
  SUBSCRIPTION = 'subscription',
  PLAN = 'plan',
  INVITATION = 'invitation',
  SESSION = 'session',
  API_KEY = 'api_key',
  SECURITY_EVENT = 'security_event',
  LOCKOUT = 'lockout',
  PASSWORD_RESET = 'password_reset',
  EMAIL_VERIFICATION = 'email_verification',
  REGISTRATION_OTP = 'registration_otp',
}

export enum GraphEdgeType {
  // Ownership/Containment
  OWNS = 'owns',
  CONTAINS = 'contains',
  PART_OF = 'part_of',
  MEMBER_OF = 'member_of',
  PARENT_OF = 'parent_of',
  CHILD_OF = 'child_of',

  // Relationships
  SUPPLIES_TO = 'supplies_to',
  BUYS_FROM = 'buys_from',
  PARTNERS_WITH = 'partners_with',
  COMPETES_WITH = 'competes_with',
  ACQUIRED = 'acquired',
  MERGED_WITH = 'merged_with',
  SUBSIDIARY_OF = 'subsidiary_of',

  // Procurement
  HAS_PURCHASE_ORDER = 'has_purchase_order',
  HAS_REQUISITION = 'has_requisition',
  HAS_QUOTE = 'has_quote',
  HAS_RFX = 'has_rfx',
  HAS_CONTRACT = 'has_contract',
  HAS_RATE_CONTRACT = 'has_rate_contract',
  HAS_BUDGET = 'has_budget',
  HAS_COST_CENTER = 'has_cost_center',
  APPROVES = 'approves',
  REJECTS = 'rejects',

  // Inventory/Logistics
  STORED_AT = 'stored_at',
  SHIPPED_FROM = 'shipped_from',
  SHIPPED_TO = 'shipped_to',
  TRANSFERRED_TO = 'transferred_to',
  RECEIVED_AT = 'received_at',
  HAS_LOT = 'has_lot',
  HAS_INVENTORY = 'has_inventory',
  HAS_BOM = 'has_bom',
  HAS_BLUEPRINT = 'has_blueprint',
  MANUFACTURES = 'manufactures',
  ASSEMBLES = 'assembles',
  CONSUMES = 'consumes',
  PRODUCES = 'produces',

  // Finance
  HAS_INVOICE = 'has_invoice',
  HAS_PAYMENT = 'has_payment',
  PAYS_TO = 'pays_to',
  RECEIVES_FROM = 'receives_from',
  HAS_CREDIT_LIMIT = 'has_credit_limit',
  HAS_PAYMENT_TERMS = 'has_payment_terms',
  CURRENCY_EXPOSURE = 'currency_exposure',
  FX_HEDGE = 'fx_hedge',

  // Quality/Compliance
  HAS_NCR = 'has_ncr',
  HAS_CAPA = 'has_capa',
  HAS_INSPECTION = 'has_inspection',
  HAS_CERTIFICATION = 'has_certification',
  COMPLIES_WITH = 'complies_with',
  VIOLATES = 'violates',
  AUDITED = 'audited',
  HAS_FINDING = 'has_finding',

  // Risk
  HAS_RISK = 'has_risk',
  MITIGATES = 'mitigates',
  ESCALATES_TO = 'escalates_to',
  CAUSES = 'causes',
  TRIGGERS = 'triggers',
  DEPENDS_ON = 'depends_on',
  IMPACTS = 'impacts',

  // People/Organization
  REPORTS_TO = 'reports_to',
  MANAGES = 'manages',
  WORKS_ON = 'works_on',
  ASSIGNED_TO = 'assigned_to',
  RESPONSIBLE_FOR = 'responsible_for',
  ACCOUNTABLE_FOR = 'accountable_for',
  CONSULTED_ON = 'consulted_on',
  INFORMED_OF = 'informed_of',
  HAS_ROLE = 'has_role',
  HAS_PERMISSION = 'has_permission',
  BELONGS_TO_TEAM = 'belongs_to_team',
  BELONGS_TO_DEPARTMENT = 'belongs_to_department',

  // Knowledge/Information
  REFERENCES = 'references',
  CITES = 'cites',
  DERIVES_FROM = 'derives_from',
  VERSION_OF = 'version_of',
  SUPERSEDES = 'supersedes',
  RELATED_TO = 'related_to',
  SIMILAR_TO = 'similar_to',
  TAGGED_WITH = 'tagged_with',
  CATEGORIZED_AS = 'categorized_as',
  HAS_METADATA = 'has_metadata',
  GENERATED_BY = 'generated_by',
  TRIGGERED_BY = 'triggered_by',
  CORRELATES_WITH = 'correlates_with',
  PREDICTS = 'predicts',
  RECOMMENDS = 'recommends',
  ANOMALY_IN = 'anomaly_in',
  INSIGHT_ABOUT = 'insight_about',
  ACTION_FOR = 'action_for',
  MEASURES = 'measures',
  KPI_FOR = 'kpi_for',
  DASHBOARD_SHOWS = 'dashboard_shows',
  REPORT_CONTAINS = 'report_contains',
  ALERT_FOR = 'alert_for',
  NOTIFIES = 'notifies',
  MENTIONS = 'mentions',
  REPLIES_TO = 'replies_to',
  ATTACHES_TO = 'attaches_to',

  // Technical
  INTEGRATES_WITH = 'integrates_with',
  CALLS_API = 'calls_api',
  SUBSCRIBES_TO = 'subscribes_to',
  PUBLISHES_TO = 'publishes_to',
  TRIGGERS_WORKFLOW = 'triggers_workflow',
  EXECUTES_AUTOMATION = 'executes_automation',
  USES_MODEL = 'uses_model',
  TRAINS_ON = 'trains_on',
  DEPLOYS_TO = 'deploys_to',
  MONITORS = 'monitors',
  SENSES = 'senses',
  CONTROLS = 'controls',
  ORCHESTRATES = 'orchestrates',
  CHOREOGRAPHES = 'choreographs',
  EVENT_SOURCES = 'event_sources',
  COMMANDS = 'commands',
  QUERIES = 'queries',
  TRANSFORMS = 'transforms',
  VALIDATES = 'validates',
  ENRICHES = 'enriches',
  AGGREGATES = 'aggregates',
  PARTITIONS = 'partitions',
  REPLICATES = 'replicates',
  BACKS_UP = 'backs_up',
  RESTORES = 'restores',
  MIGRATES_TO = 'migrates_to',
  SYNC_WITH = 'sync_with',
  FEDERATES_WITH = 'federates_with',
  BLOCKCHAIN_RECORDS = 'blockchain_records',
  SMART_CONTRACT_EXECUTES = 'smart_contract_executes',
  TOKEN_TRANSFERS = 'token_transfers',
  DIGITAL_TWIN_MIRRORS = 'digital_twin_mirrors',
  IOT_DEVICE_REPORTS = 'iot_device_reports',
  SENSOR_MEASURES = 'sensor_measures',
  TELEMETRY_FROM = 'telemetry_from',
  EDI_EXCHANGES_WITH = 'edi_exchanges_with',
  PUNCHOUT_CONNECTS = 'punchout_connects',
  PCARD_USED_FOR = 'pcard_used_for',
  EXPENSE_FOR = 'expense_for',
  TRAVEL_FOR = 'travel_for',
  TIME_SPENT_ON = 'time_spent_on',
  PAID_IN = 'paid_in',
  LEAVE_FOR = 'leave_for',
  SHIFT_FOR = 'shift_for',
  SCHEDULED_FOR = 'scheduled_for',
  MEETING_WITH = 'meeting_with',
  RECORDED_IN = 'recorded_in',
  TRANSCRIBED_FROM = 'transcribed_from',
  ACTION_FROM = 'action_from',
  DECIDED_IN = 'decided_in',
  VOTED_IN = 'voted_in',
  SURVEY_ABOUT = 'survey_about',
  RESPONSE_TO = 'response_to',
  FEEDBACK_ON = 'feedback_on',
  REVIEW_OF = 'review_of',
  RATING_FOR = 'rating_for',
  COMMENT_ON = 'comment_on',
}

export enum GraphNodeStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ARCHIVED = 'archived',
  DELETED = 'deleted',
  PENDING = 'pending',
  DRAFT = 'draft',
}

@Entity('knowledge_graph_nodes')
@Index(['organizationId', 'nodeType', 'status'])
@Index(['organizationId', 'entityType', 'entityId'], { unique: true, where: '"entityId" IS NOT NULL' })
@Index(['name'])
@Index(['createdAt'])
export class KnowledgeGraphNode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'enum', enum: GraphNodeType })
  nodeType: GraphNodeType;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  entityType: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  entityId: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: GraphNodeStatus, default: GraphNodeStatus.ACTIVE })
  status: GraphNodeStatus;

  @Column({ type: 'jsonb', nullable: true })
  properties: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  embeddings: number[]; // Vector embeddings for semantic search

  @Column({ type: 'float', nullable: true })
  centralityScore: number;

  @Column({ type: 'float', nullable: true })
  influenceScore: number;

  @Column({ type: 'float', nullable: true })
  riskScore: number;

  @Column({ type: 'float', nullable: true })
  valueScore: number;

  @Column({ type: 'uuid', nullable: true })
  createdByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_user_id' })
  createdByUser: User;

  @Column({ type: 'uuid', nullable: true })
  updatedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by_user_id' })
  updatedByUser: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastSyncedAt: Date;

  @Column({ type: 'int', default: 0 })
  inDegree: number;

  @Column({ type: 'int', default: 0 })
  outDegree: number;

  @Column({ type: 'int', default: 0 })
  totalDegree: number;
}

@Entity('knowledge_graph_edges')
@Index(['organizationId', 'edgeType'])
@Index(['sourceNodeId'])
@Index(['targetNodeId'])
@Index(['organizationId', 'sourceNodeId', 'targetNodeId', 'edgeType'], { unique: true })
@Index(['createdAt'])
export class KnowledgeGraphEdge {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  sourceNodeId: string;

  @ManyToOne(() => KnowledgeGraphNode)
  @JoinColumn({ name: 'source_node_id' })
  sourceNode: KnowledgeGraphNode;

  @Column({ type: 'uuid' })
  @Index()
  targetNodeId: string;

  @ManyToOne(() => KnowledgeGraphNode)
  @JoinColumn({ name: 'target_node_id' })
  targetNode: KnowledgeGraphNode;

  @Column({ type: 'enum', enum: GraphEdgeType })
  edgeType: GraphEdgeType;

  @Column({ type: 'float', default: 1.0 })
  weight: number;

  @Column({ type: 'float', nullable: true })
  confidence: number;

  @Column({ type: 'jsonb', nullable: true })
  properties: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  validFrom: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  validTo: Date;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'uuid', nullable: true })
  createdByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_user_id' })
  createdByUser: User;

  @Column({ type: 'varchar', length: 100, nullable: true })
  source: string; // 'system', 'user', 'ai', 'integration', 'inference'

  @Column({ type: 'varchar', length: 100, nullable: true })
  inferenceRuleId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('knowledge_graph_communities')
@Index(['organizationId'])
@Index(['algorithm'])
export class KnowledgeGraphCommunity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100 })
  algorithm: string; // 'louvain', 'leiden', 'label_propagation', 'infomap', 'custom'

  @Column({ type: 'jsonb' })
  nodeIds: string[];

  @Column({ type: 'float' })
  modularity: number;

  @Column({ type: 'int' })
  size: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  detectedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'detected_by_user_id' })
  detectedByUser: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('graph_traversal_paths')
@Index(['organizationId', 'sourceNodeId', 'targetNodeId'])
@Index(['organizationId', 'algorithm'])
export class GraphTraversalPath {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  sourceNodeId: string;

  @ManyToOne(() => KnowledgeGraphNode)
  @JoinColumn({ name: 'source_node_id' })
  sourceNode: KnowledgeGraphNode;

  @Column({ type: 'uuid' })
  targetNodeId: string;

  @ManyToOne(() => KnowledgeGraphNode)
  @JoinColumn({ name: 'target_node_id' })
  targetNode: KnowledgeGraphNode;

  @Column({ type: 'varchar', length: 100 })
  algorithm: string; // 'shortest_path', 'all_paths', 'bfs', 'dfs', 'dijkstra', 'astar', 'custom'

  @Column({ type: 'jsonb' })
  path: Array<{
    nodeId: string;
    edgeId: string;
    edgeType: string;
    weight: number;
  }>;

  @Column({ type: 'float' })
  totalWeight: number;

  @Column({ type: 'int' })
  hopCount: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  requestedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'requested_by_user_id' })
  requestedByUser: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}