import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { In, Repository } from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Shipment } from '../../shipment/entities/shipment.entity';
import { Supplier } from '../../srm/entities/supplier.entity';
import {
  ComplianceCheckEntity,
  CustomsDeclarationEntity,
  DeclarationStatus,
  HSCodeEntity,
  LicenseStatus,
  RiskLevel,
  TradeAgreementEntity,
  TradeLicenseEntity,
  TradePartyEntity,
} from '../entities/trade-compliance.entity';
import { TradeComplianceService } from './trade-compliance.service';
import { TradeProductClassificationEntity } from '../entities/trade-product-classification.entity';
import {
  TradeComplianceAuditEntity,
  TradeOriginRuleEntity,
  TradePreferenceClaimEntity,
} from '../entities/trade-workspace.entity';

type PageOptions = { limit?: number; offset?: number };

@Injectable()
export class TradeComplianceWorkspaceService {
  constructor(
    @InjectRepository(Organization) private readonly organizationRepo: Repository<Organization>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(Product) private readonly productRepo: Repository<Product>,
    @InjectRepository(PurchaseOrder) private readonly purchaseOrderRepo: Repository<PurchaseOrder>,
    @InjectRepository(Shipment) private readonly shipmentRepo: Repository<Shipment>,
    @InjectRepository(Supplier) private readonly supplierRepo: Repository<Supplier>,
    @InjectRepository(HSCodeEntity) private readonly hsCodeRepo: Repository<HSCodeEntity>,
    @InjectRepository(ComplianceCheckEntity) private readonly checkRepo: Repository<ComplianceCheckEntity>,
    @InjectRepository(TradePartyEntity) private readonly partyRepo: Repository<TradePartyEntity>,
    @InjectRepository(TradeLicenseEntity) private readonly licenseRepo: Repository<TradeLicenseEntity>,
    @InjectRepository(CustomsDeclarationEntity) private readonly declarationRepo: Repository<CustomsDeclarationEntity>,
    @InjectRepository(TradeAgreementEntity) private readonly agreementRepo: Repository<TradeAgreementEntity>,
    @InjectRepository(TradeProductClassificationEntity) private readonly classificationRepo: Repository<TradeProductClassificationEntity>,
    @InjectRepository(TradeOriginRuleEntity) private readonly originRuleRepo: Repository<TradeOriginRuleEntity>,
    @InjectRepository(TradeComplianceAuditEntity) private readonly auditRepo: Repository<TradeComplianceAuditEntity>,
    @InjectRepository(TradePreferenceClaimEntity) private readonly claimRepo: Repository<TradePreferenceClaimEntity>,
    private readonly tradeService: TradeComplianceService,
  ) {}

  private page(options: PageOptions) {
    const rawLimit = Number(options.limit ?? 20);
    const rawOffset = Number(options.offset ?? 0);
    if (!Number.isInteger(rawLimit) || rawLimit < 1 || !Number.isInteger(rawOffset) || rawOffset < 0) {
      throw new BadRequestException('limit must be positive and offset cannot be negative');
    }
    return { limit: Math.min(rawLimit, 100), offset: rawOffset };
  }

  private requiredText(value: unknown, field: string): string {
    if (typeof value !== 'string' || !value.trim()) throw new BadRequestException(`${field} is required`);
    return value.trim();
  }

  private finiteNonNegative(value: unknown, field: string): number {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0) throw new BadRequestException(`${field} must be a non-negative number`);
    return number;
  }

  private async tenantProduct(organizationId: string, productId: string): Promise<Product> {
    const product = await this.productRepo.findOne({ where: { id: productId, organization_id: organizationId } });
    if (!product) throw new NotFoundException('Product not found in this organization');
    return product;
  }

  private async tenantAgreement(organizationId: string, idOrCode: string): Promise<TradeAgreementEntity> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idOrCode);
    const agreement = isUuid
      ? await this.agreementRepo.findOne({ where: { id: idOrCode, organizationId } })
      : await this.agreementRepo.findOne({ where: { code: idOrCode, organizationId } });
    if (!agreement) throw new NotFoundException('Trade agreement not found in this organization');
    return agreement;
  }

  private screeningView(check: ComplianceCheckEntity, party?: TradePartyEntity) {
    const matchScore = Math.round(Math.max(0, ...(party?.sanctionsScreening?.matches || []).map(match => Number(match.matchScore || 0))) * 100);
    const type = check.screenedData?.screeningType || (check.checkType === 'transaction' ? 'shipment' : 'party');
    const result = check.result === 'potential_match' ? 'requires_review' : check.result;
    return {
      id: check.id,
      screening_number: `SCR-${check.id.slice(0, 8).toUpperCase()}`,
      screening_type: type,
      screened_entity_type: check.screenedData?.screenedEntityType || party?.partyType || 'party',
      screened_entity_id: check.screenedData?.screenedEntityId || party?.id,
      party_id: party?.id,
      screened_entity_name: party?.name || check.screenedData?.partyName || 'Unknown party',
      screened_entity_country: party?.address?.country || check.screenedData?.country || '',
      result,
      match_score: matchScore,
      screened_at: check.createdAt,
      matches: party?.sanctionsScreening?.matches || check.details?.matches || [],
    };
  }

  async createScreening(organizationId: string, userId: string, body: any) {
    const name = this.requiredText(body.screened_entity_name, 'screened_entity_name');
    const screeningType = body.screening_type || 'party';
    const partyType = body.screened_entity_type || screeningType;
    const address = body.screened_entity_address
      ? { street: String(body.screened_entity_address), city: '', state: '', postalCode: '', country: body.screened_entity_country || '' }
      : body.screened_entity_country ? { street: '', city: '', state: '', postalCode: '', country: body.screened_entity_country } : undefined;
    const result = await this.tradeService.screenParty(organizationId, userId, {
      partyName: name,
      partyType,
      address,
      identifiers: body.screened_entity_id ? { source_entity_id: String(body.screened_entity_id) } : undefined,
    });
    result.check.screenedData = {
      ...(result.check.screenedData || {}),
      screeningType,
      screenedEntityType: body.screened_entity_type || partyType,
      screenedEntityId: body.screened_entity_id || result.party.id,
      country: body.screened_entity_country || '',
    };
    await this.checkRepo.save(result.check);
    return this.screeningView(result.check, result.party);
  }

  async reviewScreening(organizationId: string, userId: string, checkId: string, body: { matchIndex?: number; reviewStatus?: string; notes?: string }) {
    const check = await this.checkRepo.findOne({ where: { id: checkId, organizationId }, relations: ['party'] });
    if (!check?.party) throw new NotFoundException('Screening record not found');
    if (!Number.isInteger(body.matchIndex) || body.matchIndex < 0) throw new BadRequestException('matchIndex must be a zero-based non-negative integer');
    if (!['cleared', 'confirmed', 'false_positive'].includes(body.reviewStatus || '')) throw new BadRequestException('Invalid screening review result');
    const party = await this.tradeService.reviewScreeningMatch(
      organizationId,
      userId,
      check.party.id,
      body.matchIndex,
      body.reviewStatus as 'cleared' | 'confirmed' | 'false_positive',
      body.notes,
    );
    check.result = party.sanctionsScreening.status;
    check.details = {
      ...(check.details || { checksPerformed: [], matches: [], requiredActions: [] }),
      matches: (party.sanctionsScreening.matches || []).map(match => ({
        rule: `sanctions:${match.list}`,
        matchedValue: match.matchedEntity,
        expectedValue: party.name,
        severity: match.matchScore >= 0.95 ? RiskLevel.CRITICAL : RiskLevel.HIGH,
      })),
      requiredActions: party.sanctionsScreening.status === 'clear' ? [] : ['Manual review required'],
    };
    await this.checkRepo.save(check);
    return this.screeningView(check, party);
  }

  async listScreenings(organizationId: string, query: PageOptions & { screening_type?: string; result?: string; screened_entity_type?: string }) {
    const { limit, offset } = this.page(query);
    const qb = this.checkRepo.createQueryBuilder('check')
      .leftJoinAndSelect('check.party', 'party')
      .where('check.organization_id = :organizationId', { organizationId });
    if (query.screening_type) qb.andWhere("check.screened_data->>'screeningType' = :screeningType", { screeningType: query.screening_type });
    if (query.screened_entity_type) qb.andWhere("check.screened_data->>'screenedEntityType' = :entityType", { entityType: query.screened_entity_type });
    if (query.result === 'requires_review') qb.andWhere('check.result = :result', { result: 'potential_match' });
    else if (query.result) qb.andWhere('check.result = :result', { result: query.result });
    const [checks, total] = await qb.orderBy('check.created_at', 'DESC').skip(offset).take(limit).getManyAndCount();
    return { data: checks.map(check => this.screeningView(check, check.party)), total };
  }

  async screenTransaction(organizationId: string, userId: string, body: { purchase_order_id?: string; shipment_id?: string }) {
    const poId = body.purchase_order_id || (body.shipment_id
      ? (await this.shipmentRepo.findOne({ where: { id: body.shipment_id, organization_id: organizationId } }))?.po_id
      : undefined);
    if (!poId) throw new BadRequestException('A purchase_order_id or valid shipment_id is required');
    const po = await this.purchaseOrderRepo.findOne({
      where: { id: poId, organization_id: organizationId },
      relations: ['order_items', 'order_items.product'],
    });
    if (!po) throw new NotFoundException('Purchase order not found in this organization');
    if (body.shipment_id) {
      const shipment = await this.shipmentRepo.findOne({ where: { id: body.shipment_id, organization_id: organizationId, po_id: po.id } });
      if (!shipment) throw new NotFoundException('Shipment not found for this purchase order');
    }
    let supplierName = po.supplier_name;
    if (!supplierName && po.supplier_id) {
      supplierName = (await this.supplierRepo.findOne({ where: { id: po.supplier_id, organization_id: organizationId } }))?.name;
    }
    if (!supplierName) throw new BadRequestException('The purchase order needs a supplier name before it can be screened');

    const result = await this.tradeService.screenParty(organizationId, userId, {
      partyName: supplierName,
      partyType: 'supplier',
      checkSanctions: true,
      checkRestrictions: true,
      checkLicenses: true,
    });
    result.check.checkType = 'transaction';
    result.check.transactionId = po.id;
    result.check.screenedData = {
      ...(result.check.screenedData || {}),
      screeningType: 'shipment',
      screenedEntityType: body.shipment_id ? 'Shipment' : 'PurchaseOrder',
      screenedEntityId: body.shipment_id || po.id,
      purchaseOrderId: po.id,
      shipmentId: body.shipment_id || null,
    };
    await this.checkRepo.save(result.check);
    return this.screeningView(result.check, result.party);
  }

  async listClassifications(organizationId: string, query: PageOptions & { hs_code?: string; eccn?: string }) {
    const { limit, offset } = this.page(query);
    const qb = this.classificationRepo.createQueryBuilder('classification')
      .where('classification.organization_id = :organizationId', { organizationId });
    if (query.hs_code) qb.andWhere('classification.hs_code ILIKE :hsCode', { hsCode: `%${query.hs_code}%` });
    if (query.eccn) qb.andWhere('classification.eccn ILIKE :eccn', { eccn: `%${query.eccn}%` });
    const [rows, total] = await qb.orderBy('classification.classified_at', 'DESC').skip(offset).take(limit).getManyAndCount();
    const products = rows.length ? await this.productRepo.find({ where: { id: In(rows.map(row => row.productId)), organization_id: organizationId } }) : [];
    const byId = new Map(products.map(product => [product.id, product]));
    return { data: rows.map(row => this.classificationView(row, byId.get(row.productId))), total };
  }

  private classificationView(row: TradeProductClassificationEntity, product?: Product) {
    return {
      id: row.id,
      organization_id: row.organizationId,
      product_id: row.productId,
      product: product ? { id: product.id, name: product.name } : null,
      hs_code: row.hsCode,
      hs_description: row.hsDescription,
      eccn: row.eccn,
      eccn_description: row.eccnDescription,
      usml_category: row.usmlCategory,
      eu_dual_use_code: row.euDualUseCode,
      wassennaar_code: row.wassenaarCode,
      customs_tariff_number: row.customsTariffNumber,
      customs_duty_rate: Number(row.customsDutyRate),
      duty_currency: row.dutyCurrency,
      is_duty_free: row.isDutyFree,
      classified_at: row.classifiedAt,
      verified_at: row.verifiedAt,
    };
  }

  async createClassification(organizationId: string, userId: string, body: any) {
    const productId = this.requiredText(body.product_id, 'product_id');
    const hsCode = this.requiredText(body.hs_code, 'hs_code');
    const product = await this.tenantProduct(organizationId, productId);
    const hs = await this.hsCodeRepo.findOne({ where: { organizationId, code: hsCode, isActive: true } });
    if (!hs) throw new NotFoundException('Active HS code not found in this organization');
    const rate = this.finiteNonNegative(body.customs_duty_rate ?? 0, 'customs_duty_rate');
    if (rate > 100) throw new BadRequestException('customs_duty_rate cannot exceed 100');
    let row = await this.classificationRepo.findOne({ where: { organizationId, productId } });
    row = this.classificationRepo.create({
      ...(row || {}),
      organizationId,
      productId,
      hsCode,
      hsDescription: body.hs_description || hs.description,
      eccn: body.eccn || null,
      eccnDescription: body.eccn_description || null,
      usmlCategory: body.usml_category || null,
      euDualUseCode: body.eu_dual_use_code || null,
      wassenaarCode: body.wassenaar_code || null,
      customsTariffNumber: body.customs_tariff_number || null,
      customsDutyRate: rate,
      dutyCurrency: body.duty_currency || 'USD',
      isDutyFree: Boolean(body.is_duty_free),
      classifiedById: userId,
      classifiedAt: new Date(),
    });
    const saved = await this.classificationRepo.save(row);
    product.hs_code = hsCode;
    await this.productRepo.save(product);
    return this.classificationView(saved, product);
  }

  async listLicenses(organizationId: string, query: PageOptions & { license_type?: string; status?: string; product_id?: string }) {
    const { limit, offset } = this.page(query);
    const qb = this.licenseRepo.createQueryBuilder('license').where('license.organization_id = :organizationId', { organizationId });
    if (query.license_type) qb.andWhere('license.license_type = :licenseType', { licenseType: query.license_type });
    if (query.status) qb.andWhere('license.status = :status', { status: query.status === 'denied' ? LicenseStatus.REJECTED : query.status });
    if (query.product_id) qb.andWhere("license.metadata->>'product_id' = :productId", { productId: query.product_id });
    const [rows, total] = await qb.orderBy('license.created_at', 'DESC').skip(offset).take(limit).getManyAndCount();
    const productIds = rows.map(row => row.metadata?.product_id).filter(Boolean);
    const products = productIds.length ? await this.productRepo.find({ where: { id: In(productIds), organization_id: organizationId } }) : [];
    const byId = new Map(products.map(product => [product.id, product]));
    return { data: rows.map(row => this.licenseView(row, byId.get(row.metadata?.product_id))), total };
  }

  private licenseView(row: TradeLicenseEntity, product?: Product) {
    const metadata = row.metadata || {};
    const expiration = metadata.expiration_date || row.expiryDate;
    return {
      id: row.id,
      license_number: row.licenseNumber,
      license_type: row.licenseType,
      status: row.status === LicenseStatus.REJECTED ? 'denied' : row.status,
      product_id: metadata.product_id,
      product: product ? { id: product.id, name: product.name } : null,
      quantity: Number(row.commodity?.quantity || metadata.quantity || 0),
      unit_of_measure: row.commodity?.unit || metadata.unit_of_measure || 'EA',
      value: Number(row.commodity?.value?.amount ?? metadata.value ?? 0),
      currency: row.commodity?.value?.currency || metadata.currency || 'USD',
      end_user_id: metadata.end_user_id,
      end_user_name: row.commodity?.endUser || metadata.end_user_name,
      end_user_address: metadata.end_user_address,
      end_user_country: row.countries?.destination || metadata.end_user_country,
      end_use: row.commodity?.endUse || metadata.end_use,
      issue_date: metadata.issue_date || row.issueDate || row.applicationDate,
      expiration_date: expiration,
      is_expired: Boolean(expiration && new Date(expiration).getTime() < Date.now() && row.status !== LicenseStatus.REVOKED),
      denial_reason: metadata.denial_reason,
    };
  }

  async createLicense(organizationId: string, userId: string, body: any) {
    const product = await this.tenantProduct(organizationId, this.requiredText(body.product_id, 'product_id'));
    const quantity = this.finiteNonNegative(body.quantity, 'quantity');
    const value = this.finiteNonNegative(body.value, 'value');
    const licenseType = this.requiredText(body.license_type, 'license_type');
    const issueDate = new Date(body.issue_date);
    if (!Number.isFinite(issueDate.getTime())) throw new BadRequestException('issue_date must be a valid date');
    const expirationDate = body.expiration_date ? new Date(body.expiration_date) : undefined;
    if (expirationDate && (!Number.isFinite(expirationDate.getTime()) || expirationDate < issueDate)) {
      throw new BadRequestException('expiration_date must be a valid date on or after issue_date');
    }
    const row = this.licenseRepo.create({
      organizationId,
      licenseNumber: `EXP-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`,
      licenseType,
      status: LicenseStatus.DRAFT,
      commodity: {
        hsCodes: product.hs_code ? [product.hs_code] : [],
        description: product.name,
        quantity,
        unit: body.unit_of_measure || 'EA',
        value: { amount: value, currency: body.currency || product.currency || 'USD' },
        endUse: body.end_use || '',
        endUser: body.end_user_name || undefined,
      },
      countries: { origin: product.origin_country || '', destination: body.end_user_country || '' },
      applicationDate: new Date(),
      createdById: userId,
      updatedById: userId,
      metadata: {
        product_id: product.id,
        quantity,
        unit_of_measure: body.unit_of_measure || 'EA',
        value,
        currency: body.currency || product.currency || 'USD',
        end_user_id: body.end_user_id || null,
        end_user_name: body.end_user_name || null,
        end_user_address: body.end_user_address || null,
        end_user_country: body.end_user_country || null,
        end_use: body.end_use || null,
        issue_date: issueDate.toISOString(),
        expiration_date: expirationDate?.toISOString() || null,
        conditions: body.conditions || null,
        supporting_documents: body.supporting_documents || null,
      },
    });
    return this.licenseView(await this.licenseRepo.save(row), product);
  }

  async updateLicense(organizationId: string, userId: string, id: string, body: any) {
    const row = await this.licenseRepo.findOne({ where: { id, organizationId } });
    if (!row) throw new NotFoundException('License not found');
    const allowed = new Set(Object.values(LicenseStatus));
    const target = body.status === 'denied' ? LicenseStatus.REJECTED : body.status;
    if (target && !allowed.has(target)) throw new BadRequestException('Invalid license status');
    if (target) {
      const transitions: Record<string, string[]> = {
        [LicenseStatus.DRAFT]: [LicenseStatus.SUBMITTED, LicenseStatus.REVOKED],
        [LicenseStatus.SUBMITTED]: [LicenseStatus.UNDER_REVIEW, LicenseStatus.APPROVED, LicenseStatus.REJECTED, LicenseStatus.REVOKED],
        [LicenseStatus.UNDER_REVIEW]: [LicenseStatus.APPROVED, LicenseStatus.REJECTED, LicenseStatus.REVOKED],
        [LicenseStatus.APPROVED]: [LicenseStatus.REVOKED, LicenseStatus.EXPIRED],
        [LicenseStatus.REJECTED]: [LicenseStatus.DRAFT],
        [LicenseStatus.EXPIRED]: [],
        [LicenseStatus.REVOKED]: [],
      };
      if (target !== row.status && !transitions[row.status]?.includes(target)) {
        throw new BadRequestException(`Cannot move license from ${row.status} to ${target}`);
      }
      row.status = target;
      if (target === LicenseStatus.SUBMITTED) row.applicationDate = row.applicationDate || new Date();
      if (target === LicenseStatus.APPROVED) row.issueDate = row.issueDate || new Date();
      if (target === LicenseStatus.REJECTED) row.metadata = { ...(row.metadata || {}), denial_reason: body.denial_reason || null };
    }
    for (const key of ['quantity', 'value'] as const) {
      if (body[key] !== undefined) this.finiteNonNegative(body[key], key);
    }
    row.updatedById = userId;
    const saved = await this.licenseRepo.save(row);
    const product = saved.metadata?.product_id ? await this.productRepo.findOne({ where: { id: saved.metadata.product_id, organization_id: organizationId } }) : null;
    return this.licenseView(saved, product || undefined);
  }

  async listCustomsEntries(organizationId: string, query: PageOptions & { entry_type?: string; status?: string }) {
    const { limit, offset } = this.page(query);
    const qb = this.declarationRepo.createQueryBuilder('declaration').where('declaration.organization_id = :organizationId', { organizationId });
    if (query.entry_type) qb.andWhere('declaration.declaration_type = :entryType', { entryType: query.entry_type });
    if (query.status) {
      const status = query.status === 'filed' ? DeclarationStatus.SUBMITTED : query.status === 'pre_filed' ? DeclarationStatus.DRAFT : query.status;
      qb.andWhere('declaration.status = :status', { status });
    }
    const [rows, total] = await qb.orderBy('declaration.created_at', 'DESC').skip(offset).take(limit).getManyAndCount();
    return { data: rows.map(row => this.customsView(row)), total };
  }

  private customsView(row: CustomsDeclarationEntity) {
    const metadata = row.metadata || {};
    return {
      id: row.id,
      entry_number: row.declarationNumber,
      entry_type: row.declarationType,
      status: metadata.workspace_status || (row.status === DeclarationStatus.DRAFT ? 'pre_filed' : row.status === DeclarationStatus.SUBMITTED ? 'filed' : row.status),
      shipment_id: metadata.shipment_id,
      purchase_order_id: metadata.purchase_order_id,
      importer_id: metadata.importer_id,
      importer_name: metadata.importer_name,
      broker_id: metadata.broker_id,
      broker_name: metadata.broker_name,
      entry_date: row.declarationDate,
      arrival_date: metadata.arrival_date,
      port_of_entry: metadata.port_of_entry || row.transport?.portOfDischarge,
      country_of_origin: metadata.country_of_origin,
      entered_value: Number(metadata.entered_value ?? row.totals?.totalValue?.amount ?? 0),
      currency: metadata.currency || row.totals?.totalValue?.currency || 'USD',
      duty_amount: Number(metadata.duty_amount ?? row.totals?.dutyPayable?.amount ?? 0),
      tax_amount: Number(metadata.tax_amount ?? row.totals?.taxPayable?.amount ?? 0),
      fee_amount: Number(metadata.fee_amount ?? row.totals?.feesPayable?.amount ?? 0),
      total_landed_cost: Number(metadata.entered_value ?? row.totals?.totalValue?.amount ?? 0)
        + Number(metadata.duty_amount ?? row.totals?.dutyPayable?.amount ?? 0)
        + Number(metadata.tax_amount ?? row.totals?.taxPayable?.amount ?? 0)
        + Number(metadata.fee_amount ?? row.totals?.feesPayable?.amount ?? 0),
      created_at: row.createdAt,
    };
  }

  async createCustomsEntry(organizationId: string, userId: string, body: any) {
    const entryType = this.requiredText(body.entry_type, 'entry_type');
    const enteredValue = this.finiteNonNegative(body.entered_value, 'entered_value');
    const duty = this.finiteNonNegative(body.duty_amount ?? 0, 'duty_amount');
    const tax = this.finiteNonNegative(body.tax_amount ?? 0, 'tax_amount');
    const fee = this.finiteNonNegative(body.fee_amount ?? 0, 'fee_amount');
    const entryDate = new Date(body.entry_date);
    if (!Number.isFinite(entryDate.getTime())) throw new BadRequestException('entry_date must be a valid date');

    let shipment: Shipment | null = null;
    let purchaseOrder: PurchaseOrder | null = null;
    if (body.shipment_id) {
      shipment = await this.shipmentRepo.findOne({ where: { id: body.shipment_id, organization_id: organizationId } });
      if (!shipment) throw new NotFoundException('Shipment not found in this organization');
      purchaseOrder = await this.purchaseOrderRepo.findOne({ where: { id: shipment.po_id, organization_id: organizationId }, relations: ['order_items', 'order_items.product'] });
      if (!purchaseOrder) throw new NotFoundException('The shipment purchase order was not found in this organization');
    } else if (body.purchase_order_id) {
      purchaseOrder = await this.purchaseOrderRepo.findOne({ where: { id: body.purchase_order_id, organization_id: organizationId }, relations: ['order_items', 'order_items.product'] });
      if (!purchaseOrder) throw new NotFoundException('Purchase order not found in this organization');
    }

    const sourceItems = purchaseOrder?.order_items || [];
    const items = sourceItems.map((item, index) => ({
      lineNumber: index + 1,
      hsCode: item.product?.hs_code || shipment?.customs?.hs_code || '',
      description: item.product?.name || item.component_name,
      quantity: Number(item.quantity || 0),
      unit: item.product?.moq_unit || 'EA',
      netWeight: Number(item.product?.weight || 0) * Number(item.quantity || 0),
      grossWeight: Number(item.product?.weight || 0) * Number(item.quantity || 0),
      value: { amount: Number(item.total_price || Number(item.unit_price || 0) * Number(item.quantity || 0)), currency: body.currency || purchaseOrder?.currency || 'USD' },
      originCountry: item.product?.origin_country || body.country_of_origin || '',
      preferentialOrigin: false,
      licenseNumbers: [],
      additionalCodes: [],
    }));
    const totalNetWeight = items.reduce((sum, item) => sum + item.netWeight, 0);
    const totalGrossWeight = items.reduce((sum, item) => sum + item.grossWeight, 0);
    const currency = body.currency || purchaseOrder?.currency || 'USD';
    const row = this.declarationRepo.create({
      organizationId,
      declarationNumber: `CUS-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`,
      declarationType: entryType,
      status: DeclarationStatus.DRAFT,
      declarationDate: entryDate,
      transport: {
        mode: (shipment?.transport_mode || 'sea') as any,
        portOfDischarge: body.port_of_entry || '',
      },
      items,
      totals: {
        totalValue: { amount: enteredValue, currency },
        totalNetWeight,
        totalGrossWeight,
        totalLines: items.length,
        dutyPayable: { amount: duty, currency },
        taxPayable: { amount: tax, currency },
        feesPayable: { amount: fee, currency },
      },
      metadata: {
        ...body,
        shipment_id: shipment?.id || null,
        purchase_order_id: purchaseOrder?.id || null,
        source_supplier_name: purchaseOrder?.supplier_name || null,
      },
      createdById: userId,
      updatedById: userId,
    });
    return this.customsView(await this.declarationRepo.save(row));
  }

  async updateCustomsEntry(organizationId: string, userId: string, id: string, body: { status?: string }) {
    const row = await this.declarationRepo.findOne({ where: { id, organizationId } });
    if (!row) throw new NotFoundException('Customs entry not found');
    if (!body.status) throw new BadRequestException('status is required');

    if (body.status === 'filed') {
      if (row.status !== DeclarationStatus.DRAFT) throw new BadRequestException('Only draft customs entries can be filed');
      row.status = DeclarationStatus.SUBMITTED;
      row.submittedAt = new Date();
    } else if (body.status === 'accepted') {
      if (![DeclarationStatus.DRAFT, DeclarationStatus.SUBMITTED].includes(row.status)) {
        throw new BadRequestException('Only filed customs entries can be accepted');
      }
      const check = await this.tradeService.validateDeclaration(organizationId, row.id);
      if (check.result !== 'clear') throw new BadRequestException('The declaration has unresolved compliance findings and cannot be accepted');
      row.status = DeclarationStatus.ACCEPTED;
      row.acceptedAt = new Date();
    } else if (body.status === 'cleared') {
      if (row.status !== DeclarationStatus.ACCEPTED) throw new BadRequestException('Only accepted customs entries can be released');
      row.metadata = { ...(row.metadata || {}), workspace_status: 'cleared', released_at: new Date().toISOString() };
    } else if (body.status === 'rejected') {
      if (row.status !== DeclarationStatus.SUBMITTED) throw new BadRequestException('Only filed customs entries can be rejected');
      row.status = DeclarationStatus.REJECTED;
    } else {
      throw new BadRequestException('Unsupported customs entry status');
    }
    row.updatedById = userId;
    return this.customsView(await this.declarationRepo.save(row));
  }

  async listOriginRules(organizationId: string, query: PageOptions & { agreement?: string; rule_type?: string }) {
    const { limit, offset } = this.page(query);
    const qb = this.originRuleRepo.createQueryBuilder('rule').where('rule.organization_id = :organizationId', { organizationId });
    if (query.agreement) qb.andWhere('rule.agreement = :agreement', { agreement: query.agreement });
    if (query.rule_type) qb.andWhere('rule.rule_type = :type', { type: query.rule_type });
    const [rows, total] = await qb.orderBy('rule.created_at', 'DESC').skip(offset).take(limit).getManyAndCount();
    const products = rows.length ? await this.productRepo.find({ where: { id: In(rows.map(row => row.productId)), organization_id: organizationId } }) : [];
    const byId = new Map(products.map(product => [product.id, product]));
    return { data: rows.map(row => ({ ...row, product_id: row.productId, hs_code: row.hsCode, rule_type: row.ruleType, rule_description: row.ruleDescription, minimum_value_percentage: row.minimumValuePercentage, is_active: row.isActive, effective_date: row.effectiveDate, expiration_date: row.expirationDate, product: byId.get(row.productId) ? { id: byId.get(row.productId).id, name: byId.get(row.productId).name } : null })), total };
  }

  async createOriginRule(organizationId: string, userId: string, body: any) {
    const productId = this.requiredText(body.product_id, 'product_id');
    const product = await this.tenantProduct(organizationId, productId);
    const hsCode = this.requiredText(body.hs_code, 'hs_code');
    const hs = await this.hsCodeRepo.findOne({ where: { organizationId, code: hsCode, isActive: true } });
    if (!hs) throw new NotFoundException('Active HS code not found in this organization');
    const agreement = await this.tenantAgreement(organizationId, this.requiredText(body.agreement, 'agreement'));
    const minimum = body.minimum_value_percentage === undefined || body.minimum_value_percentage === ''
      ? null : this.finiteNonNegative(body.minimum_value_percentage, 'minimum_value_percentage');
    if (minimum !== null && minimum > 100) throw new BadRequestException('minimum_value_percentage cannot exceed 100');
    const existing = await this.originRuleRepo.findOne({ where: { organizationId, productId, agreement: agreement.code } });
    const row = this.originRuleRepo.create({
      ...(existing || {}), organizationId, productId, hsCode, agreement: agreement.code,
      ruleType: this.requiredText(body.rule_type, 'rule_type'),
      ruleDescription: body.rule_description || null,
      minimumValuePercentage: minimum,
      allowedOperations: body.allowed_operations || null,
      excludedMaterials: body.excluded_materials || null,
      documentationRequirements: body.documentation_requirements || null,
      isActive: body.is_active !== false,
      effectiveDate: body.effective_date ? new Date(body.effective_date) : null,
      expirationDate: body.expiration_date ? new Date(body.expiration_date) : null,
      createdById: existing?.createdById || userId,
    });
    const saved = await this.originRuleRepo.save(row);
    return { ...saved, product: { id: product.id, name: product.name }, product_id: product.id, hs_code: saved.hsCode, rule_type: saved.ruleType, is_active: saved.isActive, effective_date: saved.effectiveDate, expiration_date: saved.expirationDate };
  }

  private agreementView(row: TradeAgreementEntity) {
    const partner = row.parties?.find(party => party.role === 'partner') || row.parties?.[0];
    return {
      id: row.id,
      agreement_code: row.code,
      name: row.name,
      description: row.metadata?.description || '',
      agreement_type: row.agreementType,
      partner_country: partner?.country || '',
      effective_date: row.entryIntoForce,
      expiration_date: row.expiryDate,
      is_active: row.metadata?.is_active !== false && (!row.expiryDate || new Date(row.expiryDate).getTime() >= Date.now()),
      rules_of_origin: row.rulesOfOrigin,
    };
  }

  async listAgreements(organizationId: string, query: PageOptions & { partner_country?: string; agreement_type?: string }) {
    const { limit, offset } = this.page(query);
    const qb = this.agreementRepo.createQueryBuilder('agreement').where('agreement.organization_id = :organizationId', { organizationId });
    if (query.agreement_type) qb.andWhere('agreement.agreement_type = :type', { type: query.agreement_type === 'fta' ? 'free_trade' : query.agreement_type });
    if (query.partner_country) qb.andWhere("EXISTS (SELECT 1 FROM jsonb_array_elements(agreement.parties) AS p WHERE p->>'role' = 'partner' AND p->>'country' ILIKE :country)", { country: query.partner_country });
    const [rows, total] = await qb.orderBy('agreement.entry_into_force', 'DESC').skip(offset).take(limit).getManyAndCount();
    return { data: rows.map(row => this.agreementView(row)), total };
  }

  async createAgreement(organizationId: string, userId: string, body: any) {
    const code = this.requiredText(body.agreement_code, 'agreement_code');
    const name = this.requiredText(body.name, 'name');
    const partnerCountry = this.requiredText(body.partner_country, 'partner_country');
    const existing = await this.agreementRepo.findOne({ where: { organizationId, code } });
    if (existing) throw new BadRequestException('Agreement code already exists in this organization');
    const effective = new Date(body.effective_date);
    if (!Number.isFinite(effective.getTime())) throw new BadRequestException('effective_date must be a valid date');
    const expiry = body.expiration_date ? new Date(body.expiration_date) : undefined;
    if (expiry && (!Number.isFinite(expiry.getTime()) || expiry < effective)) throw new BadRequestException('expiration_date must be on or after effective_date');
    const organization = await this.organizationRepo.findOne({ where: { id: organizationId } });
    if (!organization) throw new NotFoundException('Organization not found');
    const typeMap: Record<string, string> = {
      fta: 'free_trade', pta: 'preferential', free_trade: 'free_trade', preferential: 'preferential',
      customs_union: 'customs_union', economic_partnership: 'economic_partnership', bilateral: 'bilateral', multilateral: 'multilateral',
    };
    const agreementType = typeMap[body.agreement_type] || body.agreement_type;
    if (!['free_trade', 'preferential', 'customs_union', 'economic_partnership', 'bilateral', 'multilateral'].includes(agreementType)) {
      throw new BadRequestException('Invalid agreement_type');
    }
    const parties: TradeAgreementEntity['parties'] = [{ country: partnerCountry, role: 'partner', status: 'active' }];
    if (organization.country && organization.country.toLowerCase() !== partnerCountry.toLowerCase()) {
      parties.unshift({ country: organization.country, role: 'reporter', status: 'active' });
    }
    const row = this.agreementRepo.create({
      organizationId, code, name, agreementType, parties,
      rulesOfOrigin: body.rules_of_origin || null,
      preferentialRates: Array.isArray(body.tariff_schedule) ? body.tariff_schedule : [],
      entryIntoForce: effective,
      expiryDate: expiry,
      metadata: {
        description: body.description || '',
        is_active: body.is_active !== false,
        covered_products: body.covered_products || null,
        tariff_schedule: body.tariff_schedule || null,
        documentation_requirements: body.documentation_requirements || null,
      },
      createdById: userId,
      updatedById: userId,
    });
    return this.agreementView(await this.agreementRepo.save(row));
  }

  async listAudits(organizationId: string, query: PageOptions & { audit_type?: string; status?: string }) {
    const { limit, offset } = this.page(query);
    const qb = this.auditRepo.createQueryBuilder('audit').where('audit.organization_id = :organizationId', { organizationId });
    if (query.audit_type) qb.andWhere('audit.audit_type = :type', { type: query.audit_type });
    if (query.status) qb.andWhere('audit.status = :status', { status: query.status });
    const [rows, total] = await qb.orderBy('audit.planned_start_date', 'DESC').skip(offset).take(limit).getManyAndCount();
    const auditorIds = rows.map(row => row.leadAuditorId).filter(Boolean);
    const users = auditorIds.length ? await this.userRepo.find({ where: { id: In(auditorIds), organization_id: organizationId } }) : [];
    const byId = new Map(users.map(user => [user.id, user]));
    return { data: rows.map(row => ({ ...row, audit_number: row.auditNumber, audit_type: row.auditType, planned_start_date: row.plannedStartDate, planned_end_date: row.plannedEndDate, actual_start_date: row.actualStartDate, actual_end_date: row.actualEndDate, lead_auditor_id: row.leadAuditorId, lead_auditor: row.leadAuditorId ? { user: { id: byId.get(row.leadAuditorId)?.id, name: byId.get(row.leadAuditorId) ? `${byId.get(row.leadAuditorId).first_name} ${byId.get(row.leadAuditorId).last_name}` : '' } } : null })), total };
  }

  async createAudit(organizationId: string, userId: string, body: any) {
    const title = this.requiredText(body.title, 'title');
    const auditType = this.requiredText(body.audit_type, 'audit_type');
    const plannedStart = new Date(body.planned_start_date);
    if (!Number.isFinite(plannedStart.getTime())) throw new BadRequestException('planned_start_date must be a valid date');
    const plannedEnd = body.planned_end_date ? new Date(body.planned_end_date) : undefined;
    if (plannedEnd && (!Number.isFinite(plannedEnd.getTime()) || plannedEnd < plannedStart)) throw new BadRequestException('planned_end_date must be on or after planned_start_date');
    if (body.lead_auditor_id) {
      const auditor = await this.userRepo.findOne({ where: { id: body.lead_auditor_id, organization_id: organizationId } });
      if (!auditor) throw new NotFoundException('Lead auditor not found in this organization');
    }
    const row = this.auditRepo.create({
      organizationId,
      auditNumber: `TCA-${plannedStart.getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`,
      title,
      description: body.description || null,
      auditType,
      status: 'planned',
      plannedStartDate: plannedStart,
      plannedEndDate: plannedEnd,
      leadAuditorId: body.lead_auditor_id || null,
      findings: [],
      createdById: userId,
    });
    const saved = await this.auditRepo.save(row);
    return { ...saved, audit_number: saved.auditNumber, audit_type: saved.auditType, planned_start_date: saved.plannedStartDate, planned_end_date: saved.plannedEndDate, actual_start_date: saved.actualStartDate, actual_end_date: saved.actualEndDate, lead_auditor_id: saved.leadAuditorId };
  }

  async updateAudit(organizationId: string, userId: string, id: string, body: { status?: string; finding?: string }) {
    const audit = await this.auditRepo.findOne({ where: { id, organizationId } });
    if (!audit) throw new NotFoundException('Audit not found');
    if (body.finding !== undefined) {
      const description = this.requiredText(body.finding, 'finding');
      if (audit.status !== 'completed') throw new BadRequestException('Findings can be added after an audit is completed');
      audit.findings = [...(audit.findings || []), { id: randomUUID(), description, addedAt: new Date().toISOString(), addedById: userId }];
    }
    if (body.status !== undefined) {
      const transitions: Record<string, string[]> = { planned: ['in_progress', 'cancelled'], in_progress: ['completed', 'failed', 'cancelled'], completed: [], failed: [], cancelled: [] };
      if (!transitions[audit.status]?.includes(body.status)) throw new BadRequestException(`Invalid audit status transition from ${audit.status}`);
      audit.status = body.status;
      if (body.status === 'in_progress') audit.actualStartDate = new Date();
      if (['completed', 'failed', 'cancelled'].includes(body.status)) audit.actualEndDate = new Date();
    }
    if (body.finding === undefined && body.status === undefined) throw new BadRequestException('status or finding is required');
    const saved = await this.auditRepo.save(audit);
    return { ...saved, audit_number: saved.auditNumber, audit_type: saved.auditType, planned_start_date: saved.plannedStartDate, planned_end_date: saved.plannedEndDate, actual_start_date: saved.actualStartDate, actual_end_date: saved.actualEndDate };
  }

  async listPreferenceClaims(organizationId: string, query: PageOptions & { status?: string; trade_agreement_id?: string }) {
    const { limit, offset } = this.page(query);
    const qb = this.claimRepo.createQueryBuilder('claim').where('claim.organization_id = :organizationId', { organizationId });
    if (query.status) qb.andWhere('claim.status = :status', { status: query.status });
    if (query.trade_agreement_id) qb.andWhere('claim.trade_agreement_id = :agreementId', { agreementId: query.trade_agreement_id });
    const [rows, total] = await qb.orderBy('claim.claim_date', 'DESC').skip(offset).take(limit).getManyAndCount();
    const [agreements, products] = await Promise.all([
      rows.length ? this.agreementRepo.find({ where: { id: In(rows.map(row => row.tradeAgreementId)), organizationId } }) : [],
      rows.length ? this.productRepo.find({ where: { id: In(rows.map(row => row.productId)), organization_id: organizationId } }) : [],
    ]);
    const agreementById = new Map<string, TradeAgreementEntity>(agreements.map(row => [row.id, row] as [string, TradeAgreementEntity]));
    const productById = new Map<string, Product>(products.map(row => [row.id, row] as [string, Product]));
    return { data: rows.map(row => this.claimView(row, agreementById.get(row.tradeAgreementId), productById.get(row.productId))), total };
  }

  private claimView(row: TradePreferenceClaimEntity, agreement?: TradeAgreementEntity, product?: Product) {
    return {
      id: row.id,
      claim_number: row.claimNumber,
      trade_agreement_id: row.tradeAgreementId,
      trade_agreement: agreement ? { id: agreement.id, agreement_code: agreement.code, name: agreement.name } : null,
      product_id: row.productId,
      product: product ? { id: product.id, name: product.name } : null,
      hs_code: row.hsCode,
      claimed_value: Number(row.claimedValue),
      mfn_rate: Number(row.mfnRate),
      preferential_rate: Number(row.preferentialRate),
      duty_saved: Number(row.dutySaved),
      status: row.status,
      claim_date: row.claimDate,
      verification_date: row.verificationDate,
    };
  }

  async createPreferenceClaim(organizationId: string, userId: string, body: any) {
    const agreement = await this.tenantAgreement(organizationId, this.requiredText(body.trade_agreement_id, 'trade_agreement_id'));
    if (agreement.metadata?.is_active === false || (agreement.expiryDate && new Date(agreement.expiryDate).getTime() < Date.now())) {
      throw new BadRequestException('This trade agreement is inactive or expired');
    }
    const product = await this.tenantProduct(organizationId, this.requiredText(body.product_id, 'product_id'));
    const claimedValue = this.finiteNonNegative(body.claimed_value, 'claimed_value');
    if (claimedValue <= 0) throw new BadRequestException('claimed_value must be greater than zero');
    const mfnRate = this.finiteNonNegative(body.mfn_rate, 'mfn_rate');
    const preferentialRate = this.finiteNonNegative(body.preferential_rate, 'preferential_rate');
    if (mfnRate > 100 || preferentialRate > 100) throw new BadRequestException('Duty rates cannot exceed 100');
    if (preferentialRate > mfnRate) throw new BadRequestException('preferential_rate cannot exceed mfn_rate');
    const claimDate = new Date(body.claim_date || Date.now());
    if (!Number.isFinite(claimDate.getTime())) throw new BadRequestException('claim_date must be a valid date');
    const row = this.claimRepo.create({
      organizationId,
      claimNumber: `TPC-${claimDate.getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`,
      tradeAgreementId: agreement.id,
      productId: product.id,
      hsCode: body.hs_code || product.hs_code || null,
      claimedValue,
      mfnRate,
      preferentialRate,
      dutySaved: Number((claimedValue * (mfnRate - preferentialRate) / 100).toFixed(2)),
      status: 'pending',
      claimDate,
      createdById: userId,
    });
    const saved = await this.claimRepo.save(row);
    return this.claimView(saved, agreement, product);
  }

  async updatePreferenceClaim(organizationId: string, id: string, body: { status?: string }) {
    const row = await this.claimRepo.findOne({ where: { id, organizationId } });
    if (!row) throw new NotFoundException('Preference claim not found');
    if (!['verified', 'rejected'].includes(body.status || '')) throw new BadRequestException('Claim status must be verified or rejected');
    if (row.status !== 'pending' && row.status !== 'claimed') throw new BadRequestException(`Cannot verify a ${row.status} claim`);
    row.status = body.status;
    row.verificationDate = new Date();
    const saved = await this.claimRepo.save(row);
    const [agreement, product] = await Promise.all([
      this.agreementRepo.findOne({ where: { id: row.tradeAgreementId, organizationId } }),
      this.productRepo.findOne({ where: { id: row.productId, organization_id: organizationId } }),
    ]);
    return this.claimView(saved, agreement || undefined, product || undefined);
  }

  async dashboardSummary(organizationId: string) {
    const [screenings, classifications, licenses, declarations, audits, claims] = await Promise.all([
      this.checkRepo.count({ where: { organizationId } }),
      this.classificationRepo.count({ where: { organizationId } }),
      this.licenseRepo.find({ where: { organizationId }, select: ['id', 'licenseType', 'status', 'expiryDate'] }),
      this.declarationRepo.find({ where: { organizationId }, select: ['id', 'totals', 'metadata'] }),
      this.auditRepo.find({ where: { organizationId }, select: ['id', 'auditType', 'status'] }),
      this.claimRepo.find({ where: { organizationId }, select: ['id', 'status', 'dutySaved'] }),
    ]);
    const checks = await this.checkRepo.find({ where: { organizationId }, select: ['id', 'result', 'checkType'] });
    const group = <T>(values: T[], get: (value: T) => string) => {
      const counts = new Map<string, number>();
      values.forEach(value => { const key = get(value); counts.set(key, (counts.get(key) || 0) + 1); });
      return [...counts].map(([key, count]) => ({ status: key, type: key, count }));
    };
    const now = Date.now();
    const expiringSoon = licenses.filter(row => row.expiryDate && new Date(row.expiryDate).getTime() >= now && new Date(row.expiryDate).getTime() <= now + 30 * 86400000).length;
    const customTotals = declarations.reduce((sum, row) => {
      const data = row.metadata || {};
      const totals = (row.totals || {}) as CustomsDeclarationEntity['totals'];
      const duty = Number(data.duty_amount ?? totals.dutyPayable?.amount ?? 0);
      const tax = Number(data.tax_amount ?? totals.taxPayable?.amount ?? 0);
      const fees = Number(data.fee_amount ?? totals.feesPayable?.amount ?? 0);
      const entered = Number(data.entered_value ?? totals.totalValue?.amount ?? 0);
      return { duty: sum.duty + duty, landed: sum.landed + duty + tax + fees + entered };
    }, { duty: 0, landed: 0 });
    const dutySaved = claims.reduce((sum, row) => sum + Number(row.dutySaved || 0), 0);
    const resultGroups = group(checks, row => row.result);
    const licenseStatuses = group(licenses, row => row.status);
    const auditTypes = group(audits, row => row.auditType);
    return {
      overview: { totals: { screenings, classifications, licenses: licenses.length, customs_entries: declarations.length, audits: audits.length, preference_claims: claims.length } },
      screenings: { by_result: resultGroups, potential_matches: checks.filter(row => row.result === 'potential_match' || row.result === 'confirmed_match').length, by_type: group(checks, row => row.checkType) },
      licenses: { by_status: licenseStatuses, by_type: group(licenses, row => row.licenseType), expiring_soon: expiringSoon },
      customs: { total_duty: customTotals.duty, total_landed_cost: customTotals.landed },
      preferences: { total_duty_saved: dutySaved },
      audits: { by_type: auditTypes },
    };
  }
}
