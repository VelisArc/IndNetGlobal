'use client';

export interface Document {
  id: string;
  organizationId: string;
  title: string;
  description?: string;
  type: DocumentType;
  category: string;
  status: DocumentStatus;
  version: string;
  currentVersionId: string;
  tags: string[];
  language: string;
  confidentiality: 'public' | 'internal' | 'confidential' | 'restricted';
  ownerId: string;
  ownerName: string;
  department?: string;
  relatedEntities: RelatedEntity[];
  versions: DocumentVersion[];
  metadata: DocumentMetadata;
  permissions: DocumentPermission[];
  workflows: DocumentWorkflow[];
  createdAt: Date;
  updatedAt: Date;
  expiresAt?: Date;
  archivedAt?: Date;
}

export type DocumentType =
  | 'contract'
  | 'purchase_order'
  | 'invoice'
  | 'rfq'
  | 'quote'
  | 'specification'
  | 'certificate'
  | 'compliance'
  | 'policy'
  | 'procedure'
  | 'manual'
  | 'drawing'
  | 'report'
  | 'correspondence'
  | 'meeting_notes'
  | 'audit'
  | 'inspection'
  | 'test_report'
  | 'warranty'
  | 'insurance'
  | 'license'
  | 'permit'
  | 'regulation'
  | 'standard'
  | 'template'
  | 'form'
  | 'checklist'
  | 'presentation'
  | 'spreadsheet'
  | 'image'
  | 'video'
  | 'audio'
  | 'cad'
  | 'bom'
  | 'shipping_doc'
  | 'customs_doc'
  | 'quality_doc'
  | 'safety_doc'
  | 'environmental_doc'
  | 'hr_doc'
  | 'finance_doc'
  | 'legal_doc'
  | 'other';

export type DocumentStatus = 'draft' | 'review' | 'approved' | 'published' | 'archived' | 'expired' | 'superseded' | 'rejected';

export interface RelatedEntity {
  type: 'supplier' | 'customer' | 'product' | 'purchase_order' | 'contract' | 'project' | 'asset' | 'location' | 'user' | 'organization';
  id: string;
  name: string;
  relationship: string;
}

export interface DocumentVersion {
  id: string;
  documentId: string;
  versionNumber: string;
  title: string;
  description?: string;
  fileUrl: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  checksum: string;
  uploadedBy: string;
  uploadedByName: string;
  changeSummary: string;
  status: DocumentStatus;
  reviewComments: ReviewComment[];
  approvals: DocumentApproval[];
  ocrResult?: OCRResult;
  extractedData?: ExtractedData;
  createdAt: Date;
  approvedAt?: Date;
  publishedAt?: Date;
}

export interface DocumentMetadata {
  pageCount?: number;
  wordCount?: number;
  characterCount?: number;
  author?: string;
  subject?: string;
  keywords?: string[];
  creationDate?: Date;
  modificationDate?: Date;
  application?: string;
  pdfVersion?: string;
  isSearchable: boolean;
  isEncrypted: boolean;
  hasDigitalSignature: boolean;
  signatureDetails?: DigitalSignature[];
  customFields: Record<string, any>;
}

export interface DigitalSignature {
  id: string;
  signerName: string;
  signerEmail: string;
  signedAt: Date;
  certificateInfo: string;
  isValid: boolean;
  signatureType: 'electronic' | 'digital' | 'qualified';
}

export interface ReviewComment {
  id: string;
  versionId: string;
  authorId: string;
  authorName: string;
  content: string;
  position?: { page: number; x: number; y: number };
  status: 'open' | 'resolved' | 'rejected';
  createdAt: Date;
  resolvedAt?: Date;
  resolvedBy?: string;
}

export interface DocumentApproval {
  id: string;
  versionId: string;
  approverId: string;
  approverName: string;
  role: string;
  status: 'pending' | 'approved' | 'rejected' | 'delegated';
  comment?: string;
  decidedAt?: Date;
  delegatedTo?: string;
}

export interface DocumentPermission {
  id: string;
  documentId: string;
  principalType: 'user' | 'role' | 'group' | 'organization';
  principalId: string;
  principalName: string;
  permission: 'read' | 'write' | 'delete' | 'admin' | 'approve' | 'sign' | 'download' | 'share';
  grantedBy: string;
  grantedAt: Date;
  expiresAt?: Date;
}

export interface DocumentWorkflow {
  id: string;
  documentId: string;
  workflowId: string;
  workflowName: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  currentStep: string;
  startedAt: Date;
  completedAt?: Date;
  initiatedBy: string;
}

export interface OCRResult {
  id: string;
  versionId: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  engine: 'tesseract' | 'aws_textract' | 'azure_form_recognizer' | 'google_document_ai' | 'custom';
  language: string;
  pagesProcessed: number;
  totalPages: number;
  fullText: string;
  confidence: number;
  processingTimeMs: number;
  errorMessage?: string;
  regions: OCRRegion[];
  tables: OCRTable[];
  keyValuePairs: OCRKeyValuePair[];
  checkboxes: OCRCheckbox[];
  signatures: OCRSignature[];
  createdAt: Date;
  completedAt?: Date;
}

export interface OCRRegion {
  id: string;
  page: number;
  boundingBox: { x: number; y: number; width: number; height: number };
  text: string;
  confidence: number;
  type: 'paragraph' | 'line' | 'word' | 'table' | 'figure' | 'header' | 'footer' | 'list';
}

export interface OCRTable {
  id: string;
  page: number;
  boundingBox: { x: number; y: number; width: number; height: number };
  rows: number;
  columns: number;
  headers: string[];
  data: string[][];
  confidence: number;
}

export interface OCRKeyValuePair {
  id: string;
  page: number;
  key: string;
  value: string;
  keyBoundingBox: { x: number; y: number; width: number; height: number };
  valueBoundingBox: { x: number; y: number; width: number; height: number };
  confidence: number;
}

export interface OCRCheckbox {
  id: string;
  page: number;
  boundingBox: { x: number; y: number; width: number; height: number };
  checked: boolean;
  confidence: number;
  label?: string;
}

export interface OCRSignature {
  id: string;
  page: number;
  boundingBox: { x: number; y: number; width: number; height: number };
  confidence: number;
  signerName?: string;
}

export interface ExtractedData {
  documentType: DocumentType;
  entities: ExtractedEntity[];
  fields: ExtractedField[];
  lineItems: ExtractedLineItem[];
  totals: ExtractedTotal[];
  validation: ExtractionValidation;
}

export interface ExtractedEntity {
  type: 'organization' | 'person' | 'date' | 'currency' | 'address' | 'phone' | 'email' | 'tax_id' | 'iban' | 'po_number' | 'invoice_number' | 'contract_number' | 'reference_number';
  value: string;
  normalizedValue?: string;
  confidence: number;
  boundingBox?: { x: number; y: number; width: number; height: number };
  page: number;
}

export interface ExtractedField {
  name: string;
  label?: string;
  value: string;
  type: 'string' | 'number' | 'date' | 'currency' | 'boolean' | 'array';
  confidence: number;
  required: boolean;
  validated: boolean;
  validationError?: string;
}

export interface ExtractedLineItem {
  id: string;
  description: string;
  quantity?: number;
  unit?: string;
  unitPrice?: number;
  totalPrice?: number;
  taxRate?: number;
  taxAmount?: number;
  productCode?: string;
  confidence: number;
  rowIndex: number;
}

export interface ExtractedTotal {
  label: string;
  value: number;
  currency: string;
  type: 'subtotal' | 'tax' | 'discount' | 'shipping' | 'total' | 'amount_due';
  confidence: number;
}

export interface ExtractionValidation {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  completenessScore: number;
}

export interface ValidationError {
  field: string;
  message: string;
  severity: 'error' | 'warning';
  expectedValue?: string;
  actualValue?: string;
}

export interface ValidationWarning {
  field: string;
  message: string;
  suggestion?: string;
}

export interface DocumentTemplate {
  id: string;
  name: string;
  description: string;
  type: DocumentType;
  category: string;
  fileUrl: string;
  fileName: string;
  variables: TemplateVariable[];
  defaultMetadata: Partial<DocumentMetadata>;
  defaultPermissions: Omit<DocumentPermission, 'id' | 'documentId' | 'grantedBy' | 'grantedAt'>[];
  workflowId?: string;
  isActive: boolean;
  usageCount: number;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface TemplateVariable {
  id: string;
  name: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'multiselect' | 'boolean' | 'currency' | 'entity_picker';
  required: boolean;
  defaultValue?: any;
  options?: { value: any; label: string }[];
  validation?: { pattern?: string; min?: number; max?: number; custom?: string };
  description?: string;
  group?: string;
}

export interface DocumentCollection {
  id: string;
  name: string;
  description: string;
  documentIds: string[];
  query: DocumentQuery;
  isDynamic: boolean;
  ownerId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentQuery {
  types?: DocumentType[];
  categories?: string[];
  statuses?: DocumentStatus[];
  tags?: string[];
  owners?: string[];
  departments?: string[];
  dateRange?: { start: Date; end: Date };
  relatedEntities?: RelatedEntity[];
  fullTextSearch?: string;
  metadataFilters?: Record<string, any>;
  customFilters?: CustomFilter[];
}

export interface CustomFilter {
  field: string;
  operator: 'equals' | 'not_equals' | 'contains' | 'not_contains' | 'greater_than' | 'less_than' | 'in' | 'not_in' | 'is_empty' | 'is_not_empty' | 'between';
  value: any;
}

export interface DocumentSearchResult {
  documents: Document[];
  total: number;
  facets: SearchFacets;
  suggestions: string[];
  tookMs: number;
}

export interface SearchFacets {
  types: { value: DocumentType; count: number }[];
  categories: { value: string; count: number }[];
  statuses: { value: DocumentStatus; count: number }[];
  tags: { value: string; count: number }[];
  owners: { value: string; count: number }[];
  departments: { value: string; count: number }[];
  dateHistogram: { period: string; count: number }[];
}

export interface DocumentAnnotation {
  id: string;
  documentId: string;
  versionId: string;
  authorId: string;
  authorName: string;
  type: 'highlight' | 'underline' | 'strikethrough' | 'note' | 'shape' | 'stamp' | 'freehand';
  position: { page: number; x: number; y: number; width: number; height: number };
  content: string;
  color: string;
  opacity: number;
  isPrivate: boolean;
  replies: AnnotationReply[];
  createdAt: Date;
  updatedAt: Date;
}

export interface AnnotationReply {
  id: string;
  annotationId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: Date;
}

export interface DocumentComparison {
  id: string;
  baseVersionId: string;
  compareVersionId: string;
  differences: DocumentDifference[];
  summary: ComparisonSummary;
  createdAt: Date;
  createdBy: string;
}

export interface DocumentDifference {
  id: string;
  type: 'insert' | 'delete' | 'modify' | 'move' | 'format';
  page: number;
  position: { x: number; y: number };
  oldText?: string;
  newText?: string;
  oldFormat?: Record<string, any>;
  newFormat?: Record<string, any>;
  significance: 'low' | 'medium' | 'high';
}

export interface ComparisonSummary {
  insertions: number;
  deletions: number;
  modifications: number;
  moves: number;
  formatChanges: number;
  similarityScore: number;
}

export const DOCUMENT_TYPE_CONFIG: Record<DocumentType, { icon: string; color: string; description: string; typicalFields: string[] }> = {
  contract: { icon: '📄', color: 'bg-blue-500', description: 'Legal agreements and contracts', typicalFields: ['parties', 'effective_date', 'expiration_date', 'value', 'governing_law'] },
  purchase_order: { icon: '📋', color: 'bg-indigo-500', description: 'Purchase orders to suppliers', typicalFields: ['po_number', 'supplier', 'items', 'total', 'delivery_date', 'terms'] },
  invoice: { icon: '🧾', color: 'bg-emerald-500', description: 'Supplier invoices', typicalFields: ['invoice_number', 'supplier', 'date', 'due_date', 'line_items', 'total', 'tax'] },
  rfq: { icon: '❓', color: 'bg-amber-500', description: 'Request for quotation', typicalFields: ['rfq_number', 'items', 'deadline', 'requirements'] },
  quote: { icon: '💰', color: 'bg-green-500', description: 'Supplier quotations', typicalFields: ['quote_number', 'supplier', 'validity', 'items', 'total', 'terms'] },
  specification: { icon: '📐', color: 'bg-purple-500', description: 'Technical specifications', typicalFields: ['spec_number', 'product', 'requirements', 'standards', 'revision'] },
  certificate: { icon: '🏆', color: 'bg-yellow-500', description: 'Certificates and certifications', typicalFields: ['cert_number', 'issuer', 'scope', 'issue_date', 'expiry_date', 'standard'] },
  compliance: { icon: '✅', color: 'bg-teal-500', description: 'Compliance documents', typicalFields: ['regulation', 'scope', 'status', 'evidence', 'assessor', 'date'] },
  policy: { icon: '📜', color: 'bg-slate-500', description: 'Organizational policies', typicalFields: ['policy_number', 'title', 'scope', 'effective_date', 'owner', 'version'] },
  procedure: { icon: '📝', color: 'bg-gray-500', description: 'Standard operating procedures', typicalFields: ['proc_number', 'title', 'scope', 'steps', 'owner', 'version'] },
  manual: { icon: '📖', color: 'bg-blue-600', description: 'User manuals and guides', typicalFields: ['title', 'product', 'version', 'language', 'audience'] },
  drawing: { icon: '🎨', color: 'bg-pink-500', description: 'Engineering drawings', typicalFields: ['drawing_number', 'title', 'revision', 'scale', 'sheet_size', 'discipline'] },
  report: { icon: '📊', color: 'bg-cyan-500', description: 'Reports and analyses', typicalFields: ['report_number', 'title', 'period', 'author', 'confidentiality'] },
  correspondence: { icon: '📧', color: 'bg-orange-500', description: 'Letters and correspondence', typicalFields: ['date', 'from', 'to', 'subject', 'references'] },
  meeting_notes: { icon: '📝', color: 'bg-lime-500', description: 'Meeting minutes and notes', typicalFields: ['date', 'attendees', 'agenda', 'decisions', 'action_items'] },
  audit: { icon: '🔍', color: 'bg-red-500', description: 'Audit reports', typicalFields: ['audit_number', 'scope', 'auditor', 'date', 'findings', 'rating'] },
  inspection: { icon: '👁️', color: 'bg-rose-500', description: 'Inspection records', typicalFields: ['inspection_number', 'object', 'inspector', 'date', 'results', 'pass_fail'] },
  test_report: { icon: '🧪', color: 'bg-violet-500', description: 'Test and lab reports', typicalFields: ['test_number', 'sample', 'method', 'results', 'lab', 'date'] },
  warranty: { icon: '🛡️', color: 'bg-amber-600', description: 'Warranty documents', typicalFields: ['warranty_number', 'product', 'period', 'coverage', 'terms', 'provider'] },
  insurance: { icon: '🛡️', color: 'bg-blue-700', description: 'Insurance policies', typicalFields: ['policy_number', 'type', 'coverage', 'premium', 'period', 'insurer'] },
  license: { icon: '🪪', color: 'bg-indigo-600', description: 'Licenses and permits', typicalFields: ['license_number', 'type', 'issuer', 'issue_date', 'expiry_date', 'scope'] },
  permit: { icon: '📜', color: 'bg-slate-600', description: 'Permits and authorizations', typicalFields: ['permit_number', 'type', 'authority', 'issue_date', 'expiry_date', 'conditions'] },
  regulation: { icon: '📋', color: 'bg-gray-600', description: 'Regulatory documents', typicalFields: ['regulation_id', 'title', 'jurisdiction', 'effective_date', 'version'] },
  standard: { icon: '📏', color: 'bg-zinc-500', description: 'Standards and norms', typicalFields: ['standard_number', 'title', 'issuer', 'version', 'scope'] },
  template: { icon: '📄', color: 'bg-emerald-600', description: 'Document templates', typicalFields: ['template_name', 'type', 'variables', 'version'] },
  form: { icon: '📝', color: 'bg-teal-600', description: 'Forms and checklists', typicalFields: ['form_number', 'title', 'fields', 'version'] },
  checklist: { icon: '✅', color: 'bg-green-600', description: 'Checklists', typicalFields: ['checklist_number', 'title', 'items', 'version'] },
  presentation: { icon: '📽️', color: 'bg-purple-600', description: 'Presentations', typicalFields: ['title', 'author', 'date', 'event', 'slides'] },
  spreadsheet: { icon: '📈', color: 'bg-green-700', description: 'Spreadsheets', typicalFields: ['title', 'author', 'sheets', 'purpose'] },
  image: { icon: '🖼️', color: 'bg-pink-600', description: 'Images and photos', typicalFields: ['title', 'description', 'date', 'location', 'tags'] },
  video: { icon: '🎥', color: 'bg-red-600', description: 'Video files', typicalFields: ['title', 'duration', 'format', 'description'] },
  audio: { icon: '🎵', color: 'bg-rose-600', description: 'Audio files', typicalFields: ['title', 'duration', 'format', 'description'] },
  cad: { icon: '🏗️', color: 'bg-blue-800', description: 'CAD files', typicalFields: ['file_name', 'version', 'software', 'units', 'layers'] },
  bom: { icon: '📦', color: 'bg-amber-700', description: 'Bill of materials', typicalFields: ['bom_number', 'product', 'version', 'items', 'total_cost'] },
  shipping_doc: { icon: '🚚', color: 'bg-indigo-700', description: 'Shipping documents', typicalFields: ['doc_number', 'type', 'shipper', 'consignee', 'date', 'tracking'] },
  customs_doc: { icon: '🏛️', color: 'bg-slate-700', description: 'Customs documents', typicalFields: ['doc_number', 'type', 'importer', 'exporter', 'goods', 'value', 'duty'] },
  quality_doc: { icon: '🎯', color: 'bg-emerald-700', description: 'Quality documents', typicalFields: ['doc_number', 'type', 'standard', 'scope', 'results', 'date'] },
  safety_doc: { icon: '⚠️', color: 'bg-red-700', description: 'Safety documents', typicalFields: ['doc_number', 'type', 'hazard', 'controls', 'assessment', 'date'] },
  environmental_doc: { icon: '🌱', color: 'bg-green-800', description: 'Environmental documents', typicalFields: ['doc_number', 'type', 'aspect', 'impact', 'controls', 'date'] },
  hr_doc: { icon: '👥', color: 'bg-purple-700', description: 'HR documents', typicalFields: ['doc_number', 'type', 'employee', 'date', 'confidentiality'] },
  finance_doc: { icon: '💰', color: 'bg-amber-800', description: 'Finance documents', typicalFields: ['doc_number', 'type', 'period', 'amount', 'currency', 'account'] },
  legal_doc: { icon: '⚖️', color: 'bg-gray-700', description: 'Legal documents', typicalFields: ['doc_number', 'type', 'parties', 'date', 'jurisdiction', 'status'] },
  other: { icon: '📎', color: 'bg-zinc-400', description: 'Other documents', typicalFields: [] },
};

export function getDocumentTypeConfig(type: DocumentType) {
  return DOCUMENT_TYPE_CONFIG[type] || DOCUMENT_TYPE_CONFIG.other;
}

export function getDocumentStatusColor(status: DocumentStatus): string {
  switch (status) {
    case 'draft': return 'bg-slate-100 text-slate-700 border-slate-200';
    case 'review': return 'bg-amber-100 text-amber-700 border-amber-200';
    case 'approved': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
    case 'published': return 'bg-blue-100 text-blue-700 border-blue-200';
    case 'archived': return 'bg-slate-100 text-slate-500 border-slate-200';
    case 'expired': return 'bg-red-100 text-red-700 border-red-200';
    case 'superseded': return 'bg-purple-100 text-purple-700 border-purple-200';
    case 'rejected': return 'bg-red-100 text-red-700 border-red-200';
    default: return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export function getConfidentialityColor(confidentiality: Document['confidentiality']): string {
  switch (confidentiality) {
    case 'public': return 'bg-green-100 text-green-700 border-green-200';
    case 'internal': return 'bg-blue-100 text-blue-700 border-blue-200';
    case 'confidential': return 'bg-amber-100 text-amber-700 border-amber-200';
    case 'restricted': return 'bg-red-100 text-red-700 border-red-200';
    default: return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}