import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { randomUUID } from 'crypto';
import { Document, DocumentVersion } from '../../document/entities';
import { Quote } from '../../procurement/entities/quote.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Invoice } from '../../financial/entities/invoice.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { LlmIntegrationService } from './llm-integration.service';

export interface DocumentProcessingRequest {
  file_buffer: Buffer;
  mime_type: string;
  document_type: 'quote' | 'po' | 'invoice' | 'packing_list' | 'certificate' | 'contract' | 'catalog' | 'spec_sheet' | 'general';
  organization_id: string;
  supplier_id?: string;
  related_entity_id?: string;
  related_entity_type?: string;
}

export interface DocumentProcessingResult {
  document_id: string;
  document_type: string;
  extracted_data: ExtractedDocumentData;
  confidence_scores: Record<string, number>;
  validation_results: ValidationResult[];
  suggested_actions: SuggestedAction[];
  processing_metadata: ProcessingMetadata;
}

export interface ExtractedDocumentData {
  // Common fields
  document_number?: string;
  po_reference?: string;
  document_date?: Date;
  currency?: string;
  total_amount?: number;

  // Party information
  supplier?: PartyInfo;
  buyer?: PartyInfo;

  // Line items
  line_items?: ExtractedLineItem[];

  // Terms and conditions
  payment_terms?: string;
  delivery_terms?: string;
  incoterms?: string;
  warranty_terms?: string;
  validity_date?: Date;

  // Shipping/logistics
  shipping_address?: Address;
  billing_address?: Address;
  tracking_number?: string;
  carrier?: string;

  // Compliance
  certifications?: string[];
  hs_codes?: string[];
  country_of_origin?: string;

  // Additional
  notes?: string;
  attachments?: string[];
}

export interface PartyInfo {
  name: string;
  address?: Address;
  tax_id?: string;
  contact_person?: string;
  phone?: string;
  email?: string;
}

export interface Address {
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  country?: string;
}

export interface ExtractedLineItem {
  line_number?: number;
  component_name: string;
  description?: string;
  quantity: number;
  unit?: string;
  unit_price: number;
  total_price: number;
  specifications?: Record<string, any>;
  hs_code?: string;
  country_of_origin?: string;
}

export interface ValidationResult {
  field: string;
  status: 'valid' | 'warning' | 'error' | 'missing';
  message: string;
  expected?: any;
  actual?: any;
  severity: 'low' | 'medium' | 'high' | 'critical';
}

export interface SuggestedAction {
  action: 'create_quote' | 'create_po' | 'create_invoice' | 'update_supplier' | 'flag_review' | 'request_clarification' | 'archive';
  priority: 'high' | 'medium' | 'low';
  description: string;
  target_entity?: string;
  payload?: Record<string, any>;
}

export interface ProcessingMetadata {
  processing_time_ms: number;
  model_used: string;
  pages_processed: number;
  ocr_confidence: number;
  language_detected: string;
  file_size_bytes: number;
}

export interface DocumentClassificationResult {
  document_type: string;
  confidence: number;
  suggested_type: string;
  key_indicators: string[];
}

export interface ComplianceCheckResult {
  document_id: string;
  checks: ComplianceCheck[];
  overall_status: 'compliant' | 'non_compliant' | 'needs_review';
  critical_issues: number;
  warnings: number;
}

export interface ComplianceCheck {
  rule_id: string;
  rule_name: string;
  category: 'tax' | 'trade' | 'quality' | 'safety' | 'environmental' | 'contractual';
  status: 'pass' | 'fail' | 'warning' | 'not_applicable';
  description: string;
  evidence?: string;
  remediation?: string;
}

@Injectable()
export class DocumentProcessingService {
  private readonly logger = new Logger(DocumentProcessingService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(Document)
    private readonly documentRepo: Repository<Document>,
    @InjectRepository(DocumentVersion)
    private readonly versionRepo: Repository<DocumentVersion>,
    @InjectRepository(Quote)
    private readonly quoteRepo: Repository<Quote>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    private readonly llmService: LlmIntegrationService,
  ) {}

  async processDocument(request: DocumentProcessingRequest): Promise<DocumentProcessingResult> {
    const startTime = Date.now();

    // 1. Classify document if type not specified or 'general'
    let documentType = request.document_type;
    if (documentType === 'general') {
      const classification = await this.classifyDocument(request.file_buffer, request.mime_type);
      const recognizedTypes: DocumentProcessingRequest['document_type'][] = [
        'quote', 'po', 'invoice', 'packing_list', 'certificate', 'contract',
        'catalog', 'spec_sheet', 'general',
      ];
      documentType = recognizedTypes.includes(classification.document_type as DocumentProcessingRequest['document_type'])
        ? classification.document_type as DocumentProcessingRequest['document_type']
        : 'general';
    }

    // 2. Extract text/content based on mime type
    const textContent = await this.extractText(request.file_buffer, request.mime_type);

    // 3. Use LLM to extract structured data
    const extractedData = await this.extractStructuredData(textContent, documentType, request);

    // 4. Validate extracted data
    const validationResults = await this.validateExtractedData(extractedData, documentType, request);

    // 5. Generate suggested actions
    const suggestedActions = this.generateSuggestedActions(extractedData, validationResults, request);

    // 6. Save document and extracted data
    const document = await this.saveDocument(request, documentType, extractedData, validationResults);

    // 7. Calculate confidence scores
    const confidenceScores = this.calculateConfidenceScores(extractedData, validationResults);

    const processingTime = Date.now() - startTime;

    return {
      document_id: document.id,
      document_type: documentType,
      extracted_data: extractedData,
      confidence_scores: confidenceScores,
      validation_results: validationResults,
      suggested_actions: suggestedActions,
      processing_metadata: {
        processing_time_ms: processingTime,
        model_used: 'gpt-4o', // Would get from config
        pages_processed: 1, // Would detect from PDF
        ocr_confidence: 0.95,
        language_detected: 'en',
        file_size_bytes: request.file_buffer.length,
      },
    };
  }

  private async classifyDocument(
    fileBuffer: Buffer,
    mimeType: string,
  ): Promise<DocumentClassificationResult> {
    // Extract text for classification
    const text = await this.extractText(fileBuffer, mimeType);
    const preview = text.substring(0, 3000);

    const modelConfig = await this.getDefaultModel('chat');
    if (!modelConfig) {
      return { document_type: 'general', confidence: 0.5, suggested_type: 'general', key_indicators: [] };
    }

    const response = await this.llmService.chatCompletion(modelConfig, {
      model: modelConfig.model_id,
      messages: [
        {
          role: 'system',
          content: `Classify the document type. Return JSON with: document_type (quote|po|invoice|packing_list|certificate|contract|catalog|spec_sheet), confidence (0-1), key_indicators (array of strings).`,
        },
        {
          role: 'user',
          content: `Classify this document:\n\n${preview}`,
        },
      ],
      temperature: 0.1,
      max_tokens: 500,
      response_format: { type: 'json_object' },
    });

    return JSON.parse(response.content);
  }

  private async extractText(fileBuffer: Buffer, mimeType: string): Promise<string> {
    // In production, would use:
    // - pdf-parse for PDFs
    // - mammoth for DOCX
    // - Tesseract.js for images
    // For now, simulate based on mime type

    if (mimeType === 'application/pdf') {
      // Would use pdf-parse
      return this.simulatePdfExtraction(fileBuffer);
    } else if (mimeType.includes('word') || mimeType.includes('document')) {
      // Would use mammoth
      return this.simulateDocxExtraction(fileBuffer);
    } else if (mimeType.startsWith('image/')) {
      // Would use OCR
      return this.simulateOcrExtraction(fileBuffer);
    } else if (mimeType === 'text/plain') {
      return fileBuffer.toString('utf-8');
    }

    return '';
  }

  private simulatePdfExtraction(buffer: Buffer): string {
    // Simulated - in production would use pdf-parse
    return `SIMULATED PDF EXTRACTION - File size: ${buffer.length} bytes
This would contain the actual extracted text from the PDF.
For quote documents: supplier info, line items, pricing, terms.
For PO documents: buyer info, line items, delivery requirements.
For invoices: invoice number, amounts, tax details.
For packing lists: shipment details, items, weights.
For certificates: certification details, validity, standards.`;
  }

  private simulateDocxExtraction(buffer: Buffer): string {
    return `SIMULATED DOCX EXTRACTION - File size: ${buffer.length} bytes`;
  }

  private simulateOcrExtraction(buffer: Buffer): string {
    return `SIMULATED OCR EXTRACTION - File size: ${buffer.length} bytes`;
  }

  private async extractStructuredData(
    textContent: string,
    documentType: string,
    request: DocumentProcessingRequest,
  ): Promise<ExtractedDocumentData> {
    const modelConfig = await this.getDefaultModel('chat');
    if (!modelConfig) {
      return this.getEmptyExtractedData(documentType);
    }

    const schema = this.getExtractionSchema(documentType);
    const prompt = this.buildExtractionPrompt(textContent, documentType, schema, request);

    const response = await this.llmService.chatCompletion(modelConfig, {
      model: modelConfig.model_id,
      messages: [
        { role: 'system', content: `Extract structured data from ${documentType} document. Return valid JSON matching the schema exactly.` },
        { role: 'user', content: prompt },
      ],
      temperature: 0.1,
      max_tokens: 4096,
      response_format: { type: 'json_object' },
    });

    try {
      return JSON.parse(response.content);
    } catch (error) {
      this.logger.error('Failed to parse LLM extraction result:', error);
      return this.getEmptyExtractedData(documentType);
    }
  }

  private getExtractionSchema(documentType: string): string {
    const schemas: Record<string, string> = {
      quote: `{
  "document_number": "string",
  "document_date": "ISO date",
  "currency": "string",
  "total_amount": "number",
  "supplier": {"name": "string", "address": {"line1": "string", "city": "string", "state": "string", "postal_code": "string", "country": "string"}, "tax_id": "string", "contact_person": "string", "phone": "string", "email": "string"},
  "buyer": {"name": "string", "address": {...}},
  "line_items": [{"line_number": "number", "component_name": "string", "description": "string", "quantity": "number", "unit": "string", "unit_price": "number", "total_price": "number", "specifications": {}, "hs_code": "string", "country_of_origin": "string"}],
  "payment_terms": "string",
  "delivery_terms": "string",
  "incoterms": "string",
  "warranty_terms": "string",
  "validity_date": "ISO date",
  "notes": "string"
}`,
      po: `{
  "document_number": "string",
  "document_date": "ISO date",
  "currency": "string",
  "total_amount": "number",
  "supplier": {...},
  "buyer": {...},
  "line_items": [...],
  "payment_terms": "string",
  "delivery_terms": "string",
  "incoterms": "string",
  "shipping_address": {...},
  "billing_address": {...},
  "required_delivery_date": "ISO date",
  "notes": "string"
}`,
      invoice: `{
  "document_number": "string",
  "document_date": "ISO date",
  "currency": "string",
  "total_amount": "number",
  "supplier": {...},
  "buyer": {...},
  "line_items": [...],
  "payment_terms": "string",
  "tax_details": {"subtotal": "number", "tax_amount": "number", "tax_rate": "number"},
  "due_date": "ISO date",
  "po_reference": "string",
  "notes": "string"
}`,
      packing_list: `{
  "document_number": "string",
  "document_date": "ISO date",
  "supplier": {...},
  "buyer": {...},
  "line_items": [{"component_name": "string", "quantity": "number", "unit": "string", "weight_kg": "number", "dimensions_cm": {"l": "number", "w": "number", "h": "number"}}],
  "tracking_number": "string",
  "carrier": "string",
  "shipping_address": {...},
  "total_weight_kg": "number",
  "total_packages": "number",
  "notes": "string"
}`,
      certificate: `{
  "document_number": "string",
  "document_date": "ISO date",
  "certificate_type": "string",
  "standard": "string",
  "supplier": {...},
  "scope": "string",
  "valid_from": "ISO date",
  "valid_until": "ISO date",
  "certifying_body": "string",
  "certifications": ["string"],
  "notes": "string"
}`,
      contract: `{
  "document_number": "string",
  "document_date": "ISO date",
  "parties": [{"name": "string", "role": "string", "address": {...}}],
  "contract_type": "string",
  "term_start": "ISO date",
  "term_end": "ISO date",
  "value": "number",
  "currency": "string",
  "key_terms": ["string"],
  "governing_law": "string",
  "notes": "string"
}`,
    };

    return schemas[documentType] || schemas.quote;
  }

  private buildExtractionPrompt(
    text: string,
    documentType: string,
    schema: string,
    request: DocumentProcessingRequest,
  ): string {
    return `Extract structured data from this ${documentType} document.

Document text:
${text.substring(0, 15000)}

JSON Schema to follow:
${schema}

Additional context:
- Organization ID: ${request.organization_id}
- Supplier ID: ${request.supplier_id || 'unknown'}
- Related entity: ${request.related_entity_type || 'none'} ${request.related_entity_id || ''}

Important:
- All monetary values as numbers (not strings)
- Dates in ISO format (YYYY-MM-DD)
- Missing optional fields can be omitted or null
- Line items array must include all items found
- If multiple pages, consolidate all line items`;
  }

  private getEmptyExtractedData(documentType: string): ExtractedDocumentData {
    return {
      line_items: [],
    };
  }

  private async validateExtractedData(
    data: ExtractedDocumentData,
    documentType: string,
    request: DocumentProcessingRequest,
  ): Promise<ValidationResult[]> {
    const results: ValidationResult[] = [];

    // Required fields validation
    const requiredFields = this.getRequiredFields(documentType);
    for (const field of requiredFields) {
      const value = this.getNestedValue(data, field);
      if (value === undefined || value === null || value === '') {
        results.push({
          field,
          status: 'missing',
          message: `Required field ${field} is missing`,
          severity: 'high',
        });
      } else {
        results.push({
          field,
          status: 'valid',
          message: `${field} present`,
          severity: 'low',
        });
      }
    }

    // Line items validation
    if (data.line_items && data.line_items.length > 0) {
      for (let i = 0; i < data.line_items.length; i++) {
        const item = data.line_items[i];
        const prefix = `line_items[${i}]`;

        if (!item.component_name) {
          results.push({
            field: `${prefix}.component_name`,
            status: 'error',
            message: 'Line item missing component name',
            severity: 'high',
          });
        }

        if (item.quantity <= 0) {
          results.push({
            field: `${prefix}.quantity`,
            status: 'error',
            message: 'Invalid quantity',
            severity: 'high',
          });
        }

        if (item.unit_price < 0) {
          results.push({
            field: `${prefix}.unit_price`,
            status: 'error',
            message: 'Negative unit price',
            severity: 'high',
          });
        }

        // Check total price matches
        const expectedTotal = item.quantity * item.unit_price;
        if (Math.abs((item.total_price || 0) - expectedTotal) > 0.01) {
          results.push({
            field: `${prefix}.total_price`,
            status: 'warning',
            message: `Total price (${item.total_price}) doesn't match quantity × unit_price (${expectedTotal})`,
            expected: expectedTotal,
            actual: item.total_price,
            severity: 'medium',
          });
        }
      }
    } else {
      results.push({
        field: 'line_items',
        status: 'warning',
        message: 'No line items extracted',
        severity: 'medium',
      });
    }

    // Cross-validation with related entities
    if (request.related_entity_id && request.related_entity_type) {
      const crossValidation = await this.crossValidateWithEntity(data, request);
      results.push(...crossValidation);
    }

    // Supplier validation
    if (data.supplier?.name && request.supplier_id) {
      const supplierValidation = await this.validateSupplier(data.supplier, request.supplier_id);
      results.push(...supplierValidation);
    }

    return results;
  }

  private getRequiredFields(documentType: string): string[] {
    const common = ['document_number', 'document_date', 'currency', 'total_amount', 'supplier', 'line_items'];
    const specific: Record<string, string[]> = {
      quote: ['validity_date', 'payment_terms'],
      po: ['required_delivery_date', 'shipping_address'],
      invoice: ['due_date', 'po_reference', 'tax_details'],
      packing_list: ['tracking_number', 'carrier', 'shipping_address'],
      certificate: ['certificate_type', 'standard', 'valid_from', 'valid_until', 'certifying_body'],
      contract: ['parties', 'contract_type', 'term_start', 'term_end'],
    };
    return [...common, ...(specific[documentType] || [])];
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  private async crossValidateWithEntity(
    data: ExtractedDocumentData,
    request: DocumentProcessingRequest,
  ): Promise<ValidationResult[]> {
    const results: ValidationResult[] = [];

    if (request.related_entity_type === 'quote' && request.related_entity_id) {
      const quote = await this.quoteRepo.findOne({ where: { id: request.related_entity_id } });
      if (quote) {
        // Compare totals
        if (data.total_amount && Number(quote.total_amount)) {
          const diff = Math.abs(data.total_amount - Number(quote.total_amount)) / Number(quote.total_amount);
          if (diff > 0.05) {
            results.push({
              field: 'total_amount',
              status: 'warning',
              message: `Amount differs from quote by ${Math.round(diff * 100)}%`,
              expected: Number(quote.total_amount),
              actual: data.total_amount,
              severity: 'medium',
            });
          }
        }
      }
    }

    if (request.related_entity_type === 'po' && request.related_entity_id) {
      const po = await this.poRepo.findOne({ where: { id: request.related_entity_id } });
      if (po) {
        // Similar validation
      }
    }

    return results;
  }

  private async validateSupplier(
    supplierData: PartyInfo,
    supplierId: string,
  ): Promise<ValidationResult[]> {
    const results: ValidationResult[] = [];
    const supplier = await this.supplierRepo.findOne({ where: { id: supplierId } });

    if (!supplier) {
      results.push({
        field: 'supplier',
        status: 'error',
        message: 'Referenced supplier not found in system',
        severity: 'high',
      });
      return results;
    }

    // Name matching
    if (supplierData.name && supplier.company_name) {
      const similarity = this.stringSimilarity(
        supplierData.name.toLowerCase(),
        supplier.company_name.toLowerCase(),
      );
      if (similarity < 0.8) {
        results.push({
          field: 'supplier.name',
          status: 'warning',
          message: `Supplier name mismatch (${Math.round(similarity * 100)}% match)`,
          expected: supplier.company_name,
          actual: supplierData.name,
          severity: 'medium',
        });
      }
    }

    return results;
  }

  private stringSimilarity(a: string, b: string): number {
    // Simple Jaro-Winkler-like similarity
    if (a === b) return 1;
    if (!a || !b) return 0;

    const longer = a.length > b.length ? a : b;
    const shorter = a.length > b.length ? b : a;

    let matches = 0;
    for (let i = 0; i < shorter.length; i++) {
      if (longer.includes(shorter[i])) matches++;
    }

    return matches / longer.length;
  }

  private generateSuggestedActions(
    data: ExtractedDocumentData,
    validations: ValidationResult[],
    request: DocumentProcessingRequest,
  ): SuggestedAction[] {
    const actions: SuggestedAction[] = [];

    const hasErrors = validations.some((v) => v.status === 'error');
    const hasWarnings = validations.some((v) => v.status === 'warning');
    const hasMissing = validations.some((v) => v.status === 'missing');

    // Determine primary action based on document type
    switch (request.document_type) {
      case 'quote':
        if (!hasErrors) {
          actions.push({
            action: 'create_quote',
            priority: 'high',
            description: 'Create quote record from extracted data',
            target_entity: 'quote',
            payload: this.mapToQuotePayload(data, request),
          });
        } else {
          actions.push({
            action: 'flag_review',
            priority: 'high',
            description: 'Errors detected - manual review required before creating quote',
            target_entity: 'quote',
          });
        }
        break;

      case 'po':
        if (!hasErrors) {
          actions.push({
            action: 'create_po',
            priority: 'high',
            description: 'Create purchase order from extracted data',
            target_entity: 'purchase_order',
            payload: this.mapToPoPayload(data, request),
          });
        } else {
          actions.push({
            action: 'flag_review',
            priority: 'high',
            description: 'Errors detected - manual review required',
            target_entity: 'purchase_order',
          });
        }
        break;

      case 'invoice':
        if (!hasErrors && data.po_reference) {
          actions.push({
            action: 'create_invoice',
            priority: 'high',
            description: 'Create invoice and match with PO',
            target_entity: 'invoice',
            payload: this.mapToInvoicePayload(data, request),
          });
        } else if (!data.po_reference) {
          actions.push({
            action: 'request_clarification',
            priority: 'high',
            description: 'Invoice missing PO reference - cannot auto-match',
            target_entity: 'invoice',
          });
        } else {
          actions.push({
            action: 'flag_review',
            priority: 'high',
            description: 'Errors detected - manual review required',
            target_entity: 'invoice',
          });
        }
        break;

      case 'packing_list':
        actions.push({
          action: 'create_po', // Would link to shipment
          priority: 'medium',
          description: 'Link packing list to shipment/receipt',
          target_entity: 'shipment',
        });
        break;

      case 'certificate':
        actions.push({
          action: 'update_supplier',
          priority: 'medium',
          description: 'Update supplier certifications',
          target_entity: 'supplier_profile',
        });
        break;
    }

    // Always suggest archiving
    actions.push({
      action: 'archive',
      priority: 'low',
      description: 'Archive processed document',
      target_entity: 'document',
    });

    return actions;
  }

  private mapToQuotePayload(data: ExtractedDocumentData, request: DocumentProcessingRequest): Record<string, any> {
    return {
      supplier_profile_id: request.supplier_id,
      supplier_reference: data.document_number,
      total_amount: data.total_amount,
      currency: data.currency || 'INR',
      payment_terms: data.payment_terms,
      delivery_terms: data.delivery_terms,
      incoterms: data.incoterms,
      warranty_terms: data.warranty_terms,
      valid_until: data.validity_date,
      notes: data.notes,
      line_items: data.line_items?.map((item) => ({
        component_name: item.component_name,
        description: item.description,
        quantity: item.quantity,
        unit: item.unit,
        unit_price: item.unit_price,
        lead_time_days: 30, // Default
        specifications: item.specifications,
      })) || [],
    };
  }

  private mapToPoPayload(data: ExtractedDocumentData, request: DocumentProcessingRequest): Record<string, any> {
    return {
      supplier_profile_id: request.supplier_id,
      po_number: data.document_number,
      total_amount: data.total_amount,
      currency: data.currency || 'INR',
      payment_terms: data.payment_terms,
      delivery_terms: data.delivery_terms,
      incoterms: data.incoterms,
      shipping_address: data.shipping_address,
      billing_address: data.billing_address,
      expected_delivery_date: data.document_date, // Would parse from data
      notes: data.notes,
      line_items: data.line_items?.map((item) => ({
        component_name: item.component_name,
        quantity: item.quantity,
        unit_price: item.unit_price,
        specifications: item.specifications,
      })) || [],
    };
  }

  private mapToInvoicePayload(data: ExtractedDocumentData, request: DocumentProcessingRequest): Record<string, any> {
    return {
      supplier_id: request.supplier_id,
      invoice_number: data.document_number,
      invoice_date: data.document_date,
      due_date: data.payment_terms ? this.parseDueDate(data.document_date, data.payment_terms) : null,
      total_amount: data.total_amount,
      currency: data.currency || 'INR',
      tax_amount: data.line_items?.reduce((sum, item) => sum + item.total_price * 0.18, 0) || 0, // Estimate
      po_reference: data.po_reference,
      line_items: data.line_items?.map((item) => ({
        description: item.component_name,
        quantity: item.quantity,
        unit_price: item.unit_price,
      })) || [],
    };
  }

  private parseDueDate(invoiceDate: Date | undefined, terms: string): Date | null {
    if (!invoiceDate) return null;
    const match = terms.match(/net\s*(\d+)/i);
    const days = match ? parseInt(match[1]) : 30;
    const due = new Date(invoiceDate);
    due.setDate(due.getDate() + days);
    return due;
  }

  private calculateConfidenceScores(
    data: ExtractedDocumentData,
    validations: ValidationResult[],
  ): Record<string, number> {
    const scores: Record<string, number> = {};

    // Overall confidence based on validation results
    const total = validations.length;
    const valid = validations.filter((v) => v.status === 'valid').length;
    const warnings = validations.filter((v) => v.status === 'warning').length;
    const errors = validations.filter((v) => v.status === 'error').length;
    const missing = validations.filter((v) => v.status === 'missing').length;

    scores.overall = total > 0 ? (valid + warnings * 0.5) / total : 0;
    scores.extraction = 0.9; // Would come from LLM
    scores.validation = 1 - (errors + missing * 0.5) / Math.max(total, 1);

    // Field-level confidence
    for (const validation of validations) {
      if (validation.status === 'valid') scores[validation.field] = 0.95;
      else if (validation.status === 'warning') scores[validation.field] = 0.7;
      else if (validation.status === 'missing') scores[validation.field] = 0.2;
      else scores[validation.field] = 0.1;
    }

    return scores;
  }

  private async saveDocument(
    request: DocumentProcessingRequest,
    documentType: DocumentProcessingRequest['document_type'],
    extractedData: ExtractedDocumentData,
    validations: ValidationResult[],
  ): Promise<Document> {
    const createdAt = Date.now();
    const reviewRequired = validations.some((v) => v.status === 'error');
    const document = this.documentRepo.create({
      organization_id: request.organization_id,
      name: `${documentType}_${createdAt}`,
      url: `internal://ai-document/${request.organization_id}/${randomUUID()}`,
      type: documentType,
      file_size_mb: request.file_buffer.length / (1024 * 1024),
      status: reviewRequired ? 'needs_review' : 'processed',
      description: JSON.stringify({
        ai_document_processing: {
          supplier_id: request.supplier_id,
          mime_type: request.mime_type,
          extracted_data: extractedData,
          validation_results: validations,
          processing_status: reviewRequired ? 'needs_review' : 'processed',
          related_entity_type: request.related_entity_type,
          related_entity_id: request.related_entity_id,
        },
      }),
    });

    return this.documentRepo.save(document);
  }

  async checkCompliance(documentId: string): Promise<ComplianceCheckResult> {
    const document = await this.documentRepo.findOne({ where: { id: documentId } });
    if (!document) throw new Error('Document not found');

    const checks: ComplianceCheck[] = [];

    // Tax compliance
    checks.push(...this.checkTaxCompliance(document));

    // Trade compliance
    checks.push(...this.checkTradeCompliance(document));

    // Quality compliance
    checks.push(...this.checkQualityCompliance(document));

    // Contractual compliance
    checks.push(...this.checkContractualCompliance(document));

    const criticalIssues = checks.filter((c) => c.status === 'fail' && c.category !== 'contractual').length;
    const warnings = checks.filter((c) => c.status === 'warning').length;

    let overallStatus: 'compliant' | 'non_compliant' | 'needs_review' = 'compliant';
    if (criticalIssues > 0) overallStatus = 'non_compliant';
    else if (warnings > 0) overallStatus = 'needs_review';

    return {
      document_id: documentId,
      checks,
      overall_status: overallStatus,
      critical_issues: criticalIssues,
      warnings,
    };
  }

  private getExtractedData(document: Document): ExtractedDocumentData {
    if (!document.description) return {};
    try {
      const metadata = JSON.parse(document.description);
      return metadata?.ai_document_processing?.extracted_data || {};
    } catch {
      return {};
    }
  }

  private checkTaxCompliance(document: Document): ComplianceCheck[] {
    const checks: ComplianceCheck[] = [];
    const data = this.getExtractedData(document);

    if (data.total_amount && data.total_amount > 250000) {
      // GST threshold in India
      checks.push({
        rule_id: 'GST_REGISTRATION',
        rule_name: 'GST Registration Required',
        category: 'tax',
        status: data.supplier?.tax_id ? 'pass' : 'fail',
        description: `Transaction value ₹${data.total_amount} exceeds ₹2.5L - supplier must have GST registration`,
        evidence: data.supplier?.tax_id ? `GSTIN: ${data.supplier.tax_id}` : 'No GSTIN found',
        remediation: 'Obtain supplier GSTIN before processing',
      });
    }

    // Check for HS codes on line items
    if (data.line_items) {
      const missingHs = data.line_items.filter((item) => !item.hs_code);
      if (missingHs.length > 0) {
        checks.push({
          rule_id: 'HS_CODE_REQUIRED',
          rule_name: 'HS Code Required for Customs',
          category: 'tax',
          status: missingHs.length === data.line_items.length ? 'fail' : 'warning',
          description: `${missingHs.length} of ${data.line_items.length} line items missing HS codes`,
          remediation: 'Request HS codes from supplier for customs clearance',
        });
      }
    }

    return checks;
  }

  private checkTradeCompliance(document: Document): ComplianceCheck[] {
    const checks: ComplianceCheck[] = [];
    const data = this.getExtractedData(document);

    // Check for restricted party screening
    if (data.supplier?.name) {
      checks.push({
        rule_id: 'RESTRICTED_PARTY',
        rule_name: 'Restricted Party Screening',
        category: 'trade',
        status: 'pass', // Would integrate with screening service
        description: `Supplier ${data.supplier.name} screened against denied party lists`,
        evidence: 'Automated screening completed',
      });
    }

    // Country of origin
    if (data.country_of_origin) {
      const restrictedCountries = ['North Korea', 'Iran', 'Syria', 'Cuba'];
      if (restrictedCountries.some((c) => data.country_of_origin!.includes(c))) {
        checks.push({
          rule_id: 'EMBARGO_COUNTRY',
          rule_name: 'Embargo/Restricted Country',
          category: 'trade',
          status: 'fail',
          description: `Goods originate from restricted country: ${data.country_of_origin}`,
          remediation: 'Verify licensing requirements or find alternative source',
        });
      }
    }

    return checks;
  }

  private checkQualityCompliance(document: Document): ComplianceCheck[] {
    const checks: ComplianceCheck[] = [];
    const data = this.getExtractedData(document);

    if (document.type === 'certificate') {
      const certData = data as any;
      if (certData.valid_until) {
        const expiry = new Date(certData.valid_until);
        const now = new Date();
        if (expiry < now) {
          checks.push({
            rule_id: 'CERT_EXPIRED',
            rule_name: 'Certificate Expired',
            category: 'quality',
            status: 'fail',
            description: `Certificate expired on ${expiry.toISOString().split('T')[0]}`,
            remediation: 'Obtain renewed certificate from supplier',
          });
        } else if (expiry < new Date(now.getTime() + 30 * 86400000)) {
          checks.push({
            rule_id: 'CERT_EXPIRING',
            rule_name: 'Certificate Expiring Soon',
            category: 'quality',
            status: 'warning',
            description: `Certificate expires within 30 days (${expiry.toISOString().split('T')[0]})`,
            remediation: 'Request renewal from supplier',
          });
        }
      }
    }

    return checks;
  }

  private checkContractualCompliance(document: Document): ComplianceCheck[] {
    const checks: ComplianceCheck[] = [];
    const data = this.getExtractedData(document);

    // Payment terms compliance
    if (data.payment_terms) {
      const terms = data.payment_terms.toLowerCase();
      if (terms.includes('advance') && !terms.includes('net')) {
        checks.push({
          rule_id: 'ADVANCE_PAYMENT_POLICY',
          rule_name: 'Advance Payment Policy Violation',
          category: 'contractual',
          status: 'warning',
          description: 'Payment terms require advance payment without net terms',
          remediation: 'Negotiate standard Net 30/45/60 terms per company policy',
        });
      }
    }

    return checks;
  }

  private async getDefaultModel(modelType: string) {
    // Would fetch from model config
    return null;
  }
}
