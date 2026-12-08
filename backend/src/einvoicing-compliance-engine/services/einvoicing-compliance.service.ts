import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  EinvoiceDocument,
  EinvoiceComplianceRule,
  EinvoiceValidationResult,
  EinvoiceTransmission,
  InvoiceType,
  InvoiceFormat,
  ComplianceStatus,
  TransmissionStatus,
  ValidationLevel,
  RuleStatus,
  RuleType,
} from '../entities';
import {
  CreateEinvoiceDocumentDto,
  UpdateEinvoiceDocumentDto,
  EinvoiceDocumentResponseDto,
  ListEinvoiceDocumentsDto,
  ValidateEinvoiceDto,
  ValidationResultDto,
  TransmitEinvoiceDto,
  TransmissionDto,
  ComplianceRuleDto,
  CreateComplianceRuleDto,
  EinvoiceComplianceStatsDto,
} from '../dto';

@Injectable()
export class EinvoicingComplianceService {
  private readonly logger = new Logger(EinvoicingComplianceService.name);

  constructor(
    @InjectRepository(EinvoiceDocument)
    private readonly documentRepository: Repository<EinvoiceDocument>,
    @InjectRepository(EinvoiceComplianceRule)
    private readonly ruleRepository: Repository<EinvoiceComplianceRule>,
    @InjectRepository(EinvoiceValidationResult)
    private readonly validationResultRepository: Repository<EinvoiceValidationResult>,
    @InjectRepository(EinvoiceTransmission)
    private readonly transmissionRepository: Repository<EinvoiceTransmission>,
  ) {}

  async createDocument(
    organizationId: string,
    createDto: CreateEinvoiceDocumentDto,
    userId: string,
  ): Promise<EinvoiceDocument> {
    const invoiceId = `INV-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;
    const einvoiceId = `EINV-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    try {
      const doc = this.documentRepository.create({
        ...createDto,
        organizationId,
        invoiceId,
        einvoiceId,
        createdById: userId,
        complianceStatus: ComplianceStatus.DRAFT,
      });
      return await this.documentRepository.save(doc);
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create e-invoice document: ${error.message}`,
      );
    }
  }

  async findDocuments(
    organizationId: string,
    filters: ListEinvoiceDocumentsDto,
  ): Promise<{ data: EinvoiceDocument[]; total: number }> {
    const query = this.documentRepository
      .createQueryBuilder('doc')
      .where('doc.organizationId = :organizationId', { organizationId });

    if (filters.complianceStatus) {
      query.andWhere('doc.complianceStatus = :status', {
        status: filters.complianceStatus,
      });
    }
    if (filters.invoiceType) {
      query.andWhere('doc.invoiceType = :type', { type: filters.invoiceType });
    }
    if (filters.invoiceFormat) {
      query.andWhere('doc.invoiceFormat = :format', {
        format: filters.invoiceFormat,
      });
    }
    if (filters.search) {
      query.andWhere(
        '(doc.invoiceNumber ILIKE :search OR doc.invoiceId ILIKE :search OR doc.einvoiceId ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit).orderBy('doc.createdAt', 'DESC');

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findDocumentById(
    organizationId: string,
    documentId: string,
  ): Promise<EinvoiceDocument> {
    const doc = await this.documentRepository.findOne({
      where: { id: documentId, organizationId },
      relations: ['validationResults', 'transmissions'],
    });

    if (!doc) {
      throw new NotFoundException(`E-invoice document not found: ${documentId}`);
    }
    return doc;
  }

  async updateDocument(
    organizationId: string,
    documentId: string,
    updateDto: UpdateEinvoiceDocumentDto,
    userId: string,
  ): Promise<EinvoiceDocument> {
    const doc = await this.findDocumentById(organizationId, documentId);
    Object.assign(doc, updateDto, { updatedById: userId });
    return await this.documentRepository.save(doc);
  }

  async deleteDocument(organizationId: string, documentId: string): Promise<void> {
    const doc = await this.findDocumentById(organizationId, documentId);
    await this.documentRepository.remove(doc);
  }

  async validateDocument(
    organizationId: string,
    documentId: string,
    validateDto: ValidateEinvoiceDto,
  ): Promise<{ document: EinvoiceDocument; results: ValidationResultDto[] }> {
    const doc = await this.findDocumentById(organizationId, documentId);

    const rules = await this.ruleRepository.find({
      where: { organizationId, status: RuleStatus.ACTIVE },
      order: { priority: 'ASC' },
    });

    const results: ValidationResultDto[] = [];
    let allValid = true;

    for (const rule of rules) {
      const isValid = this.evaluateRule(rule, doc, validateDto.validationLevel);
      const result = this.validationResultRepository.create({
        organizationId,
        documentId: doc.id,
        validationId: `VAL-${Date.now().toString(36)}-${Math.random()
          .toString(36)
          .substring(2, 6)
          .toUpperCase()}`,
        ruleId: rule.ruleId,
        ruleName: rule.name,
        isValid,
        errorCode: isValid ? undefined : 'VALIDATION_FAILED',
        errorMessage: isValid
          ? undefined
          : `Rule ${rule.name} failed validation`,
        validationMetadata: {
          ruleType: rule.ruleType,
          validationLevel: validateDto.validationLevel || ValidationLevel.STANDARD,
        },
      });
      const saved = await this.validationResultRepository.save(result);
      results.push({
        id: saved.id,
        documentId: saved.documentId,
        ruleId: saved.ruleId,
        ruleName: saved.ruleName,
        isValid: saved.isValid,
        errorCode: saved.errorCode,
        errorMessage: saved.errorMessage,
        createdAt: saved.createdAt,
      });
      if (!isValid) allValid = false;
    }

    doc.complianceStatus = allValid
      ? ComplianceStatus.VALID
      : ComplianceStatus.INVALID;
    await this.documentRepository.save(doc);

    return { document: doc, results };
  }

  private evaluateRule(
    rule: EinvoiceComplianceRule,
    doc: EinvoiceDocument,
    level?: ValidationLevel,
  ): boolean {
    const ruleType = rule.ruleType;
    const validationLevel = level || ValidationLevel.STANDARD;

    switch (ruleType) {
      case 'gst_validation':
        return this.validateGST(doc, validationLevel);
      case 'peppol_validation':
        return this.validatePeppol(doc);
      case 'ubl_validation':
        return this.validateUBL(doc);
      case 'tax_calculation':
        return this.validateTaxCalculation(doc);
      case 'format_validation':
        return this.validateFormat(doc);
      case 'business_rule':
        return this.validateBusinessRule(doc);
      default:
        return true;
    }
  }

  private validateGST(doc: EinvoiceDocument, level: ValidationLevel): boolean {
    if (doc.invoiceFormat === 'gst_inv_01' || doc.invoiceFormat === 'gst_inv_02') {
      if (!doc.gstin) return false;
      if (level === ValidationLevel.STRICT || level === ValidationLevel.FULL) {
        if (!doc.pan) return false;
        if (!doc.hsnCode && !doc.sacCode) return false;
      }
    }
    return true;
  }

  private validatePeppol(doc: EinvoiceDocument): boolean {
    if (doc.invoiceFormat === 'peppol_bis' || doc.invoiceFormat === 'peppol_billing') {
      if (!doc.supplier?.id) return false;
      if (!doc.customer?.id) return false;
    }
    return true;
  }

  private validateUBL(doc: EinvoiceDocument): boolean {
    if (doc.invoiceFormat === 'ubl_2_1') {
      if (!doc.invoiceNumber) return false;
      if (!doc.invoiceDate) return false;
    }
    return true;
  }

  private validateTaxCalculation(doc: EinvoiceDocument): boolean {
    const expectedTotal = doc.subtotal + (doc.taxAmount || 0);
    const tolerance = 0.01;
    return Math.abs(expectedTotal - doc.totalAmount) <= tolerance;
  }

  private validateFormat(doc: EinvoiceDocument): boolean {
    if (!doc.invoiceNumber || !doc.invoiceDate) return false;
    if (!doc.supplier || !doc.customer) return false;
    if (!doc.items || doc.items.length === 0) return false;
    return true;
  }

  private validateBusinessRule(doc: EinvoiceDocument): boolean {
    if (doc.totalAmount <= 0) return false;
    return true;
  }

  async transmitDocument(
    organizationId: string,
    documentId: string,
    transmitDto: TransmitEinvoiceDto,
  ): Promise<EinvoiceTransmission> {
    const doc = await this.findDocumentById(organizationId, documentId);

    if (doc.complianceStatus !== ComplianceStatus.VALID) {
      throw new BadRequestException(
        'Only valid documents can be transmitted',
      );
    }

    const transmissionId = `TXN-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    try {
      const transmission = this.transmissionRepository.create({
        organizationId,
        documentId: doc.id,
        transmissionId,
        channel: transmitDto.channel,
        endpoint: transmitDto.endpoint,
        format: doc.invoiceFormat,
        retryCount: 0,
        maxRetries: 3,
      });
      const saved = await this.transmissionRepository.save(transmission);

      doc.complianceStatus = ComplianceStatus.TRANSMITTED;
      doc.sentAt = new Date();
      await this.documentRepository.save(doc);

      return saved;
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to transmit e-invoice: ${error.message}`,
      );
    }
  }

  async findTransmissions(
    organizationId: string,
    documentId: string,
  ): Promise<EinvoiceTransmission[]> {
    return this.transmissionRepository.find({
      where: { organizationId, documentId },
      order: { createdAt: 'DESC' },
    });
  }

  async createComplianceRule(
    organizationId: string,
    createDto: CreateComplianceRuleDto,
    userId: string,
  ): Promise<EinvoiceComplianceRule> {
    const ruleId = `RULE-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    try {
      const rule = this.ruleRepository.create({
        ...createDto,
        ruleType: createDto.ruleType as RuleType,
        organizationId,
        ruleId,
        status: RuleStatus.ACTIVE,
        updatedById: userId,
      });
      return await this.ruleRepository.save(rule);
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create compliance rule: ${error.message}`,
      );
    }
  }

  async findComplianceRules(organizationId: string): Promise<EinvoiceComplianceRule[]> {
    return this.ruleRepository.find({
      where: { organizationId },
      order: { priority: 'ASC', createdAt: 'DESC' },
    });
  }

  async getStats(organizationId: string): Promise<EinvoiceComplianceStatsDto> {
    const docs = await this.documentRepository.find({
      where: { organizationId },
    });

    const totalDocuments = docs.length;
    const draftDocuments = docs.filter((d) => d.complianceStatus === ComplianceStatus.DRAFT).length;
    const pendingValidation = docs.filter((d) => d.complianceStatus === ComplianceStatus.PENDING_VALIDATION).length;
    const validDocuments = docs.filter((d) => d.complianceStatus === ComplianceStatus.VALID).length;
    const invalidDocuments = docs.filter((d) => d.complianceStatus === ComplianceStatus.INVALID).length;
    const warningDocuments = docs.filter((d) => d.complianceStatus === ComplianceStatus.WARNING).length;
    const transmittedDocuments = docs.filter((d) => d.complianceStatus === ComplianceStatus.TRANSMITTED).length;
    const acknowledgedDocuments = docs.filter((d) => d.complianceStatus === ComplianceStatus.ACKNOWLEDGED).length;
    const rejectedDocuments = docs.filter((d) => d.complianceStatus === ComplianceStatus.REJECTED).length;
    const errorDocuments = docs.filter((d) => d.complianceStatus === ComplianceStatus.ERROR).length;

    const totalIrnGenerated = docs.filter((d) => d.irn).length;
    const totalAckGenerated = docs.filter((d) => d.ackNumber).length;

    const documentsByType: Record<InvoiceType, number> = {
      [InvoiceType.INVOICE]: 0,
      [InvoiceType.CREDIT_NOTE]: 0,
      [InvoiceType.DEBIT_NOTE]: 0,
      [InvoiceType.PROFORMA]: 0,
      [InvoiceType.SELF_BILLED]: 0,
    };
    for (const doc of docs) {
      documentsByType[doc.invoiceType] = (documentsByType[doc.invoiceType] || 0) + 1;
    }

    const documentsByFormat: Record<InvoiceFormat, number> = {
      [InvoiceFormat.PEPPOL_BIS]: 0,
      [InvoiceFormat.PEPPOL_BILLING]: 0,
      [InvoiceFormat.GST_INV_01]: 0,
      [InvoiceFormat.GST_INV_02]: 0,
      [InvoiceFormat.UBL_2_1]: 0,
      [InvoiceFormat.EDIFACT]: 0,
      [InvoiceFormat.CUSTOM_XML]: 0,
      [InvoiceFormat.JSON]: 0,
    };
    for (const doc of docs) {
      documentsByFormat[doc.invoiceFormat] = (documentsByFormat[doc.invoiceFormat] || 0) + 1;
    }

    const complianceStatusDistribution: Record<ComplianceStatus, number> = {
      [ComplianceStatus.DRAFT]: draftDocuments,
      [ComplianceStatus.PENDING_VALIDATION]: pendingValidation,
      [ComplianceStatus.VALID]: validDocuments,
      [ComplianceStatus.INVALID]: invalidDocuments,
      [ComplianceStatus.WARNING]: warningDocuments,
      [ComplianceStatus.TRANSMITTED]: transmittedDocuments,
      [ComplianceStatus.ACKNOWLEDGED]: acknowledgedDocuments,
      [ComplianceStatus.REJECTED]: rejectedDocuments,
      [ComplianceStatus.ERROR]: errorDocuments,
    };

    const recentDocuments = docs
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 10)
      .map((d) => this.toResponseDto(d));

    return {
      totalDocuments,
      draftDocuments,
      pendingValidation,
      validDocuments,
      invalidDocuments,
      warningDocuments,
      transmittedDocuments,
      acknowledgedDocuments,
      rejectedDocuments,
      errorDocuments,
      totalIrnGenerated,
      totalAckGenerated,
      documentsByType,
      documentsByFormat,
      complianceStatusDistribution,
      recentDocuments,
    };
  }

  private toResponseDto(doc: EinvoiceDocument): EinvoiceDocumentResponseDto {
    return {
      id: doc.id,
      organizationId: doc.organizationId,
      invoiceId: doc.invoiceId,
      einvoiceId: doc.einvoiceId,
      invoiceNumber: doc.invoiceNumber,
      invoiceType: doc.invoiceType,
      invoiceFormat: doc.invoiceFormat,
      complianceStatus: doc.complianceStatus,
      invoiceDate: doc.invoiceDate,
      dueDate: doc.dueDate,
      totalAmount: Number(doc.totalAmount),
      currency: doc.currency,
      gstin: doc.gstin,
      irn: doc.irn,
      ackNumber: doc.ackNumber,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  }
}
