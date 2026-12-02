import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum DocumentType {
  INVOICE = 'invoice',
  PURCHASE_ORDER = 'purchase_order',
  DELIVERY_NOTE = 'delivery_note',
  PACKING_LIST = 'packing_list',
  BILL_OF_LADING = 'bill_of_lading',
  CUSTOMS_DECLARATION = 'customs_declaration',
  CERTIFICATE_OF_ORIGIN = 'certificate_of_origin',
  QUALITY_CERTIFICATE = 'quality_certificate',
  INSURANCE_CERTIFICATE = 'insurance_certificate',
  CONTRACT = 'contract',
  NDA = 'nda',
  SLA = 'sla',
  QUOTE = 'quote',
  RFQ = 'rfq',
  CATALOG = 'catalog',
  PRODUCT_SPEC = 'product_spec',
  MSDS = 'msds',
  COMPLIANCE = 'compliance',
  FINANCIAL_STATEMENT = 'financial_statement',
  BANK_STATEMENT = 'bank_statement',
  PAYMENT_ADVICE = 'payment_advice',
  CREDIT_NOTE = 'credit_note',
  DEBIT_NOTE = 'debit_note',
  RECEIPT = 'receipt',
  EXPENSE_REPORT = 'expense_report',
  TIMESHEET = 'timesheet',
  IDENTITY = 'identity',
  BUSINESS_LICENSE = 'business_license',
  TAX_CERTIFICATE = 'tax_certificate',
  CUSTOM = 'custom',
}

export enum DocumentCategory {
  PROCUREMENT = 'procurement',
  LOGISTICS = 'logistics',
  FINANCE = 'finance',
  LEGAL = 'legal',
  QUALITY = 'quality',
  COMPLIANCE = 'compliance',
  HR = 'hr',
  CUSTOM = 'custom',
}

export enum ProcessingStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  PROCESSING = 'processing',
  OCR_COMPLETE = 'ocr_complete',
  EXTRACTION_COMPLETE = 'extraction_complete',
  VALIDATION_COMPLETE = 'validation_complete',
  COMPLETED = 'completed',
  FAILED = 'failed',
  MANUAL_REVIEW = 'manual_review',
  REJECTED = 'rejected',
}

export enum OCREngine {
  TESSERACT = 'tesseract',
  AWS_TEXTRACT = 'aws_textract',
  GOOGLE_VISION = 'google_vision',
  AZURE_FORM_RECOGNIZER = 'azure_form_recognizer',
  ABBYY = 'abbyy',
  CUSTOM = 'custom',
}

export enum ExtractionMethod {
  RULE_BASED = 'rule_based',
  ML_BASED = 'ml_based',
  LLM_BASED = 'llm_based',
  HYBRID = 'hybrid',
  TEMPLATE = 'template',
}

export enum ValidationStatus {
  PASSED = 'passed',
  FAILED = 'failed',
  WARNING = 'warning',
  PENDING = 'pending',
  SKIPPED = 'skipped',
}

export enum DocumentSource {
  UPLOAD = 'upload',
  EMAIL = 'email',
  API = 'api',
  WEBHOOK = 'webhook',
  FTP = 'ftp',
  S3 = 's3',
  EDI = 'edi',
  MOBILE = 'mobile',
  SCANNER = 'scanner',
}

@Entity('documents')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'category'])
@Index(['organization_id', 'source'])
@Index(['organization_id', 'created_by'])
@Index(['organization_id', 'external_id'])
@Index(['organization_id', 'created_at'])
export class Document {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 500 })
  filename: string;

  @Column({ length: 100 })
  original_filename: string;

  @Column({ type: 'simple-enum', enum: DocumentType })
  type: DocumentType;

  @Column({ type: 'simple-enum', enum: DocumentCategory })
  category: DocumentCategory;

  @Column({ type: 'simple-enum', enum: ProcessingStatus, default: ProcessingStatus.PENDING })
  status: ProcessingStatus;

  @Column({ type: 'simple-enum', enum: DocumentSource })
  source: DocumentSource;

  @Column({ length: 100, nullable: true })
  mime_type: string;

  @Column({ type: 'bigint', default: 0 })
  file_size: number;

  @Column({ length: 500, nullable: true })
  file_path: string;

  @Column({ length: 500, nullable: true })
  storage_url: string;

  @Column({ length: 255, nullable: true })
  external_id: string;

  @Column({ type: 'simple-json', nullable: true })
  source_metadata: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  processing_config: ProcessingConfig;

  @Column({ type: 'simple-json', nullable: true })
  ocr_result: OCRResult;

  @Column({ type: 'simple-json', nullable: true })
  extraction_result: ExtractionResult;

  @Column({ type: 'simple-json', nullable: true })
  validation_result: ValidationResult;

  @Column({ type: 'simple-json', default: '{}' })
  classified_data: ClassifiedData;

  @Column({ type: 'simple-json', default: '[]' })
  annotations: Annotation[];

  @Column({ type: 'simple-json', default: '{}' })
  metadata: DocumentMetadata;

  @Column({ type: 'simple-json', default: '{}' })
  permissions: {
    view: string[];
    edit: string[];
    delete: string[];
    process: string[];
    admin: string[];
  };

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @Column({ type: 'simple-json', default: '{}' })
  tags: string[];

  @Column({ type: 'int', default: 0 })
  page_count: number;

  @Column({ type: 'int', default: 0 })
  processing_time_ms: number;

  @Column({ type: 'int', default: 0 })
  retry_count: number;

  @Column({ type: Date, nullable: true })
  processed_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  error: ProcessingError;

  @Column({ type: 'simple-json', default: '{}' })
  metrics: DocumentMetrics;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  versions?: DocumentVersion[];
}

export interface ProcessingConfig {
  ocrEngine: OCREngine;
  ocrConfig: OCRConfig;
  extractionMethod: ExtractionMethod;
  extractionConfig: ExtractionConfig;
  validationRules: ValidationRule[];
  classificationEnabled: boolean;
  classificationModel?: string;
  language: string[];
  preprocessing: PreprocessingConfig;
  postprocessing: PostprocessingConfig;
  confidenceThreshold: number;
  autoApproveThreshold: number;
  manualReviewThreshold: number;
}

export interface OCRConfig {
  engine: OCREngine;
  apiKey?: string;
  endpoint?: string;
  region?: string;
  modelId?: string;
  language: string[];
  detectOrientation: boolean;
  detectHandwriting: boolean;
  detectTables: boolean;
  detectForms: boolean;
  detectKeyValuePairs: boolean;
  detectSignatures: boolean;
  detectBarcodes: boolean;
  detectCheckboxes: boolean;
  detectRadioButtons: boolean;
  customConfig?: Record<string, any>;
}

export interface ExtractionConfig {
  method: ExtractionMethod;
  modelId?: string;
  promptTemplate?: string;
  fewShotExamples?: FewShotExample[];
  schema?: ExtractionSchema;
  fields: ExtractionField[];
  tables: ExtractionTable[];
  keyValuePairs: ExtractionKeyValuePair[];
  lineItems: LineItemConfig;
  customLogic?: string;
}

export interface FewShotExample {
  input: string;
  output: any;
  description?: string;
}

export interface ExtractionSchema {
  type: 'object';
  properties: Record<string, any>;
  required: string[];
}

export interface ExtractionField {
  name: string;
  label: string;
  type: 'string' | 'number' | 'date' | 'currency' | 'percentage' | 'boolean' | 'email' | 'phone' | 'address' | 'vat_number' | 'iban' | 'swift' | 'custom';
  required: boolean;
  description?: string;
  regex?: string;
  format?: string;
  validation?: ValidationRule;
  location?: FieldLocation;
  alternatives?: string[];
  defaultValue?: any;
  transform?: string;
}

export interface FieldLocation {
  page?: number;
  region?: { x: number; y: number; width: number; height: number };
  anchor?: string;
  relativeTo?: string;
  position?: 'above' | 'below' | 'left' | 'right' | 'near';
}

export interface ExtractionTable {
  name: string;
  label: string;
  required: boolean;
  columns: ExtractionTableColumn[];
  detection: TableDetectionConfig;
  validation?: ValidationRule;
}

export interface ExtractionTableColumn {
  name: string;
  label: string;
  type: 'string' | 'number' | 'date' | 'currency' | 'quantity' | 'unit' | 'sku' | 'description';
  required: boolean;
  format?: string;
}

export interface TableDetectionConfig {
  method: 'ocr' | 'ml' | 'template' | 'ruled_lines' | 'bordered' | 'borderless';
  headerRows: number;
  footerRows: number;
  minRows: number;
  maxRows: number;
  columnDetection: 'auto' | 'fixed' | 'regex';
  customConfig?: Record<string, any>;
}

export interface ExtractionKeyValuePair {
  key: string;
  label: string;
  required: boolean;
  valueType: 'string' | 'number' | 'date' | 'currency' | 'boolean';
  location?: FieldLocation;
}

export interface LineItemConfig {
  enabled: boolean;
  tableName?: string;
  fields: ExtractionTableColumn[];
  groupBy?: string;
  aggregate?: LineItemAggregate[];
}

export interface LineItemAggregate {
  field: string;
  operation: 'sum' | 'avg' | 'min' | 'max' | 'count';
  outputField: string;
}

export interface ValidationRule {
  id: string;
  name: string;
  type: 'required' | 'format' | 'range' | 'cross_field' | 'business_rule' | 'custom';
  field: string;
  config: Record<string, any>;
  severity: 'error' | 'warning' | 'info';
  message: string;
  isActive: boolean;
}

export interface PreprocessingConfig {
  deskew: boolean;
  denoise: boolean;
  binarize: boolean;
  enhanceContrast: boolean;
  removeBorders: boolean;
  rotate: boolean;
  crop: boolean;
  customSteps?: PreprocessingStep[];
}

export interface PreprocessingStep {
  name: string;
  type: 'filter' | 'transform' | 'enhance' | 'custom';
  config: Record<string, any>;
  order: number;
}

export interface PostprocessingConfig {
  mergeFields: FieldMergeRule[];
  calculateFields: CalculatedField[];
  normalizeData: NormalizationRule[];
  enrichData: EnrichmentRule[];
}

export interface FieldMergeRule {
  outputField: string;
  inputFields: string[];
  separator?: string;
  format?: string;
}

export interface CalculatedField {
  name: string;
  formula: string;
  dependencies: string[];
  type: 'string' | 'number' | 'date' | 'currency';
}

export interface NormalizationRule {
  field: string;
  type: 'uppercase' | 'lowercase' | 'trim' | 'remove_special' | 'standardize_date' | 'standardize_currency' | 'standardize_phone' | 'standardize_address' | 'custom';
  config?: Record<string, any>;
}

export interface EnrichmentRule {
  field: string;
  source: 'internal' | 'external_api' | 'database' | 'cache';
  config: Record<string, any>;
  cacheTTL?: number;
}

export interface OCRResult {
  engine: OCREngine;
  version: string;
  pages: OCRPage[];
  fullText: string;
  confidence: number;
  language: string;
  processingTimeMs: number;
  warnings: string[];
}

export interface OCRPage {
  pageNumber: number;
  width: number;
  height: number;
  angle: number;
  widthInches: number;
  heightInches: number;
  words: OCRWord[];
  lines: OCRLINE[];
  paragraphs: OCRParagraph[];
  tables: OCRTable[];
  forms: OCRForm[];
  keyValuePairs: OCRKeyValuePair[];
  signatures: OCRSignature[];
  barcodes: OCRBarcode[];
  checkboxes: OCRCheckbox[];
  radioButtons: OCRRadioButton[];
  confidence: number;
}

export interface OCRWord {
  text: string;
  confidence: number;
  boundingBox: BoundingBox;
  polygon?: number[][];
}

export interface OCRLINE {
  text: string;
  confidence: number;
  boundingBox: BoundingBox;
  words: OCRWord[];
}

export interface OCRParagraph {
  text: string;
  confidence: number;
  boundingBox: BoundingBox;
  lines: OCRLINE[];
}

export interface OCRTable {
  id: string;
  rows: OCRTableRow[];
  columns: OCRTableColumn[];
  confidence: number;
  boundingBox: BoundingBox;
}

export interface OCRTableRow {
  index: number;
  cells: OCRTableCell[];
  isHeader: boolean;
}

export interface OCRTableColumn {
  index: number;
  header?: string;
  width: number;
}

export interface OCRTableCell {
  rowIndex: number;
  columnIndex: number;
  text: string;
  confidence: number;
  boundingBox: BoundingBox;
  isHeader: boolean;
  rowSpan: number;
  colSpan: number;
}

export interface OCRForm {
  id: string;
  fields: OCRFormField[];
  confidence: number;
  boundingBox: BoundingBox;
}

export interface OCRFormField {
  name: string;
  label?: string;
  value: string;
  confidence: number;
  boundingBox: BoundingBox;
  type: 'text' | 'checkbox' | 'radio' | 'signature' | 'date' | 'number';
}

export interface OCRKeyValuePair {
  key: string;
  value: string;
  keyConfidence: number;
  valueConfidence: number;
  keyBoundingBox: BoundingBox;
  valueBoundingBox: BoundingBox;
}

export interface OCRSignature {
  id: string;
  boundingBox: BoundingBox;
  confidence: number;
  isSigned: boolean;
  signerName?: string;
  signedAt?: Date;
}

export interface OCRBarcode {
  id: string;
  type: string;
  value: string;
  confidence: number;
  boundingBox: BoundingBox;
}

export interface OCRCheckbox {
  id: string;
  checked: boolean;
  confidence: number;
  boundingBox: BoundingBox;
  label?: string;
}

export interface OCRRadioButton {
  id: string;
  groupId: string;
  selected: boolean;
  confidence: number;
  boundingBox: BoundingBox;
  label?: string;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
  page: number;
}

export interface ExtractionResult {
  method: ExtractionMethod;
  modelVersion?: string;
  fields: ExtractedField[];
  tables: ExtractedTable[];
  keyValuePairs: ExtractedKeyValuePair[];
  lineItems: ExtractedLineItem[];
  confidence: number;
  processingTimeMs: number;
  warnings: string[];
  rawOutput?: any;
}

export interface ExtractedField {
  name: string;
  label: string;
  value: any;
  confidence: number;
  boundingBox?: BoundingBox;
  pageNumber?: number;
  validationStatus: ValidationStatus;
  validationMessages: string[];
  source: 'ocr' | 'ml' | 'llm' | 'template' | 'default' | 'calculated';
}

export interface ExtractedTable {
  name: string;
  label: string;
  rows: ExtractedTableRow[];
  columns: ExtractedTableColumn[];
  confidence: number | null;
  validationStatus: ValidationStatus;
  validationMessages: string[];
}

export interface ExtractedTableRow {
  index: number;
  cells: Record<string, ExtractedTableCell>;
  confidence: number;
  validationStatus: ValidationStatus;
}

export interface ExtractedTableCell {
  value: any;
  confidence: number;
  boundingBox?: BoundingBox;
  validationStatus: ValidationStatus;
}

export interface ExtractedTableColumn {
  name: string;
  label: string;
  type: string;
}

export interface ExtractedKeyValuePair {
  key: string;
  label: string;
  value: any;
  confidence: number | null;
  validationStatus: ValidationStatus;
}

export interface ExtractedLineItem {
  index: number;
  fields: Record<string, ExtractedField>;
  confidence: number | null;
  validationStatus: ValidationStatus;
  lineNumber?: number;
}

export interface ValidationResult {
  overallStatus: ValidationStatus;
  rules: ValidationRuleResult[];
  summary: ValidationSummary;
  processingTimeMs: number;
}

export interface ValidationRuleResult {
  ruleId: string;
  ruleName: string;
  field: string;
  status: ValidationStatus;
  message: string;
  expectedValue?: any;
  actualValue?: any;
  severity: 'error' | 'warning' | 'info';
}

export interface ValidationSummary {
  totalRules: number;
  passed: number;
  failed: number;
  warnings: number;
  skipped: number;
  criticalFailures: number;
}

export interface ClassifiedData {
  documentType: DocumentType;
  category: DocumentCategory;
  confidence: number | null;
  suggestedType?: DocumentType;
  suggestedCategory?: DocumentCategory;
  alternativeTypes: { type: DocumentType; confidence: number }[];
  language: string;
  pageCount: number;
  hasTables: boolean;
  hasForms: boolean;
  hasSignatures: boolean;
  hasBarcodes: boolean;
  entities: ExtractedEntity[];
  topics: string[];
  sentiment?: 'positive' | 'negative' | 'neutral';
  summary?: string;
}

export interface ExtractedEntity {
  type: 'organization' | 'person' | 'date' | 'currency' | 'percentage' | 'email' | 'phone' | 'address' | 'vat_number' | 'iban' | 'swift' | 'product' | 'quantity' | 'unit' | 'custom';
  value: string;
  normalizedValue?: any;
  confidence: number;
  boundingBox?: BoundingBox;
  pageNumber?: number;
  context?: string;
}

export interface Annotation {
  id: string;
  type: 'highlight' | 'underline' | 'strikethrough' | 'note' | 'correction' | 'approval' | 'rejection' | 'question';
  pageNumber: number;
  boundingBox: BoundingBox;
  text: string;
  author: string;
  authorId: string;
  color: string;
  createdAt: Date;
  updatedAt: Date;
  resolved: boolean;
  resolvedBy?: string;
  resolvedAt?: Date;
  replies: AnnotationReply[];
}

export interface AnnotationReply {
  id: string;
  text: string;
  author: string;
  authorId: string;
  createdAt: Date;
}

export interface DocumentMetadata {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string[];
  creator?: string;
  producer?: string;
  creationDate?: Date;
  modificationDate?: Date;
  pages?: number;
  pageSize?: { width: number; height: number };
  isEncrypted: boolean;
  isSigned: boolean;
  signatures?: DigitalSignature[];
  fonts?: string[];
  images?: DocumentImage[];
  bookmarks?: DocumentBookmark[];
  forms?: DocumentFormField[];
  customMetadata?: Record<string, any>;
}

export interface DigitalSignature {
  id: string;
  signerName: string;
  signerEmail?: string;
  signedAt: Date;
  certificateInfo?: CertificateInfo;
  isValid: boolean;
  validationDetails?: string;
}

export interface CertificateInfo {
  issuer: string;
  subject: string;
  validFrom: Date;
  validTo: Date;
  serialNumber: string;
  thumbprint: string;
}

export interface DocumentImage {
  pageNumber: number;
  index: number;
  width: number;
  height: number;
  format: string;
  size: number;
  boundingBox: BoundingBox;
  isInline: boolean;
}

export interface DocumentBookmark {
  title: string;
  pageNumber: number;
  level: number;
  children?: DocumentBookmark[];
}

export interface DocumentFormField {
  name: string;
  type: string;
  value: any;
  defaultValue?: any;
  options?: string[];
  isRequired: boolean;
  isReadOnly: boolean;
  boundingBox: BoundingBox;
  pageNumber: number;
}

export interface ProcessingError {
  code: string;
  message: string;
  stage: 'upload' | 'preprocessing' | 'ocr' | 'extraction' | 'validation' | 'classification' | 'postprocessing' | 'storage' | 'callback' | 'unknown';
  details?: any;
  timestamp: Date;
  recoverable: boolean;
  retryCount: number;
  stackTrace?: string;
}

export interface DocumentMetrics {
  ocrConfidence: number;
  extractionConfidence: number;
  validationScore: number;
  classificationConfidence: number | null;
  processingTimeMs: number;
  ocrTimeMs: number;
  extractionTimeMs: number;
  validationTimeMs: number | null;
  fileSize: number;
  pageCount: number | null;
  wordCount: number | null;
  characterCount: number | null;
  tableCount: number | null;
  formFieldCount: number | null;
  signatureCount: number | null;
  barcodeCount: number | null;
  entityCount: number | null;
  annotationCount: number | null;
}

export interface DocumentVersion {
  id: string;
  document_id: string;
  document: Document;
  version: number;
  filename: string;
  file_path: string;
  file_size: number;
  mime_type: string;
  changes: string;
  created_by: string;
  creator: User;
  created_at: Date;
}

export interface DocumentProcessingJob {
  id: string;
  organization_id: string;
  document_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  priority: number;
  stages: ProcessingStage[];
  currentStage: number;
  startedAt: Date;
  completedAt?: Date;
  error?: ProcessingError;
  created_at: Date;
}

export interface ProcessingStage {
  name: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  startedAt?: Date;
  completedAt?: Date;
  duration: number;
  input?: any;
  output?: any;
  error?: ProcessingError;
  metrics?: Record<string, number>;
}

export interface DocumentBatch {
  id: string;
  organization_id: string;
  name: string;
  description?: string;
  documents: string[];
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'partial';
  totalDocuments: number;
  processedDocuments: number;
  successfulDocuments: number;
  failedDocuments: number;
  startedAt?: Date;
  completedAt?: Date;
  created_by: string;
  created_at: Date;
}

export interface DocumentTemplate {
  id: string;
  organization_id: string;
  name: string;
  description?: string;
  documentType: DocumentType;
  category: DocumentCategory;
  ocrConfig: OCRConfig;
  extractionConfig: ExtractionConfig;
  validationRules: ValidationRule[];
  classificationConfig: ClassificationConfig;
  isActive: boolean;
  isDefault: boolean;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface ClassificationConfig {
  enabled: boolean;
  modelId?: string;
  customLabels?: string[];
  confidenceThreshold: number;
  fallbackToRules: boolean;
  rules: ClassificationRule[];
}

export interface ClassificationRule {
  id: string;
  name: string;
  condition: 'filename' | 'content' | 'metadata' | 'sender' | 'subject' | 'custom';
  pattern: string;
  documentType: DocumentType;
  category: DocumentCategory;
  priority: number;
  isActive: boolean;
}

export interface DocumentWorkflow {
  id: string;
  organization_id: string;
  name: string;
  description?: string;
  trigger: WorkflowTrigger;
  steps: WorkflowStep[];
  isActive: boolean;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface WorkflowTrigger {
  type: 'document_uploaded' | 'document_processed' | 'validation_failed' | 'manual_review' | 'scheduled' | 'webhook';
  config: Record<string, any>;
}

export interface WorkflowStep {
  id: string;
  name: string;
  type: 'notify' | 'approve' | 'reject' | 'route' | 'transform' | 'export' | 'archive' | 'custom_action' | 'wait' | 'condition';
  config: Record<string, any>;
  conditions?: WorkflowCondition[];
  onSuccess?: string;
  onFailure?: string;
  timeout?: number;
  retryCount?: number;
}

export interface WorkflowCondition {
  field: string;
  operator: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'nin' | 'contains' | 'starts_with' | 'ends_with' | 'is_null' | 'is_not_null';
  value: any;
  logic?: 'and' | 'or';
}

export interface DocumentSearchQuery {
  query?: string;
  types?: DocumentType[];
  categories?: DocumentCategory[];
  statuses?: ProcessingStatus[];
  dateRange?: { from: Date; to: Date };
  tags?: string[];
  entities?: ExtractedEntity[];
  confidenceRange?: { min: number; max: number };
  page?: number;
  limit?: number;
  sortBy?: 'created_at' | 'updated_at' | 'processed_at' | 'filename';
  sortOrder?: 'ASC' | 'DESC';
}

export interface DocumentSearchResult {
  documents: Document[];
  total: number;
  facets: DocumentFacets;
  suggestions: string[];
}

export interface DocumentFacets {
  types: { type: DocumentType; count: number }[];
  categories: { category: DocumentCategory; count: number }[];
  statuses: { status: ProcessingStatus; count: number }[];
  tags: { tag: string; count: number }[];
  dateHistogram: { date: string; count: number }[];
  confidenceHistogram: { range: string; count: number }[];
}
