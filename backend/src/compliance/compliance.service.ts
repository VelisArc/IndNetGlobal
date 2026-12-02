import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, DeepPartial, ILike, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Organization } from '../iam/entities/organization.entity';
import {
  optionalDate,
  optionalUuid,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  EWAY_BILL_STATUSES,
  EWAY_BILL_TRANSPORT_MODES,
  EWAY_DOC_TYPE_CODES,
  EWAY_TRANSPORT_MODE_CODES,
  EwayBill,
  EwayBillStatus,
  EwayBillTransportMode,
} from './entities/eway-bill.entity';
import {
  GST_RETURN_STATUSES,
  GST_RETURN_TRANSITIONS,
  GST_RETURN_TYPES,
  GstReturn,
  GstReturnType,
  Gstr1AdvanceEntry,
  Gstr1B2bEntry,
  Gstr1B2csEntry,
  Gstr1DocEntry,
  Gstr1HsnEntry,
  Gstr1NilEntry,
  Gstr1Sections,
} from './entities/gst-return.entity';
import {
  ITC_MATCH_STATUSES,
  ITC_UNRESOLVED_STATUSES,
  ItcReconciliation,
  ItcMatchStatus,
} from './entities/itc-reconciliation.entity';
import {
  TAX_INVOICE_DIRECTIONS,
  TAX_INVOICE_STATUSES,
  TAX_INVOICE_TRANSITIONS,
  TaxInvoice,
  TaxInvoiceDirection,
  TaxInvoiceLine,
  TaxInvoiceStatus,
} from './entities/tax-invoice.entity';
import { ComplianceTaxProfile } from './entities/compliance-tax-profile.entity';
import {
  ComplianceHsnCode,
  SUPPLY_TYPES,
  SupplyType,
} from './entities/compliance-hsn-code.entity';
import {
  COMPLIANCE_DOC_TYPES,
  ComplianceDocument,
  ComplianceDocType,
} from './entities/compliance-document.entity';
import {
  COMPLIANCE_FORMS,
  ComplianceFiling,
  ComplianceForm,
  FILING_DUE_DAYS,
  FilingStatus,
} from './entities/compliance-filing.entity';
import * as gst from './compliance-gst.util';
import { createHash, randomBytes } from 'crypto';

const round2 = gst.round2;
const GSTIN_LENGTH = gst.GSTIN_LENGTH;
const EWAY_BILL_VALUE_THRESHOLD = gst.EWAY_BILL_VALUE_THRESHOLD;
const MAX_LINES = 200;
const MAX_ITC_IMPORT_ROWS = 200;
/** GSTR-3B is due on the 20th of the month following the return period. */
const GSTR3B_DUE_DAY = 20;
/** Statutory interest on delayed payment of tax: 18% per annum. */
const INTEREST_RATE_PA = 18;

export interface DraftLineInput {
  description?: string;
  hsn_sac?: string;
  quantity?: number;
  unit?: string;
  unit_price?: number;
  gst_rate?: number;
  cess_rate?: number;
}

export interface DraftInvoiceInput {
  direction?: string;
  counterparty_name?: string;
  counterparty_gstin?: string;
  place_of_supply?: string;
  buyer_state_code?: string;
  invoice_date?: string;
  due_date?: string;
  lines?: DraftLineInput[];
  currency?: string;
  source_po_id?: string;
  linked_payment_reference?: string;
  notes?: string;
}

interface OwnOrganization {
  id: string;
  name: string;
  tax_id: string | null;
  gstin: string | null;
  state_code: string | null;
  state: string | null;
  city: string | null;
  address: string | null;
  pin_code: string | null;
  phone: string | null;
  email: string | null;
}

@Injectable()
export class ComplianceService {
  constructor(
    @InjectRepository(TaxInvoice)
    private readonly invoiceRepo: Repository<TaxInvoice>,
    @InjectRepository(EwayBill)
    private readonly ewbRepo: Repository<EwayBill>,
    @InjectRepository(GstReturn)
    private readonly returnRepo: Repository<GstReturn>,
    @InjectRepository(ItcReconciliation)
    private readonly itcRepo: Repository<ItcReconciliation>,
    @InjectRepository(ComplianceTaxProfile)
    private readonly profileRepo: Repository<ComplianceTaxProfile>,
    @InjectRepository(ComplianceHsnCode)
    private readonly hsnRepo: Repository<ComplianceHsnCode>,
    @InjectRepository(ComplianceDocument)
    private readonly documentRepo: Repository<ComplianceDocument>,
    @InjectRepository(ComplianceFiling)
    private readonly filingRepo: Repository<ComplianceFiling>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ============================================================
  // Internal helpers
  // ============================================================

  private toDateString(value: unknown): string | null {
    if (value === undefined || value === null || value === '') return null;
    const date = value instanceof Date ? value : new Date(String(value));
    if (!Number.isFinite(date.getTime())) return null;
    return date.toISOString().slice(0, 10);
  }

  private async loadOwnOrganization(orgId: string): Promise<OwnOrganization> {
    const org: Organization | null = await this.orgRepo.findOne({
      where: { id: orgId },
    });
    const taxId = org?.tax_id ? String(org.tax_id).trim().toUpperCase() : null;
    const gstin = taxId && gst.isValidGstin(taxId) ? taxId : null;
    const stateCode =
      gst.resolveStateCode(org?.state) || (gstin ? gst.gstinStateCode(gstin) : null);
    return {
      id: orgId,
      name: org?.name ? String(org.name).trim() : '',
      tax_id: org?.tax_id ? String(org.tax_id).trim() : null,
      gstin,
      state_code: stateCode,
      state: org?.state ? String(org.state).trim() : null,
      city: org?.city ? String(org.city).trim() : null,
      address: org?.address ? String(org.address).trim() : null,
      pin_code: org?.pin_code ? String(org.pin_code).trim() : null,
      phone: org?.phone ? String(org.phone).trim() : null,
      email: org?.email ? String(org.email).trim() : null,
    };
  }

  private ownGstin(org: OwnOrganization, context: string): string {
    if (!org.gstin) {
      throw new BadRequestException(
        `Your organization GSTIN is required to ${context}. Add the GSTIN to the organization profile first.`,
      );
    }
    return org.gstin;
  }

  /**
   * Server-side document numbers: `<PREFIX>-<YYYYMMDD>-<4 digit sequence>`,
   * unique per organisation and never accepted from a request body.
   */
  private async nextDocumentNumber(
    repo: Repository<any>,
    orgId: string,
    column: string,
    prefix: string,
  ): Promise<string> {
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const base = `${prefix}-${day}-`;
    const where: Record<string, unknown> = {
      organization_id: orgId,
      [column]: ILike(`${base}%`),
    };
    const latest = await repo.findOne({
      where,
      order: { [column]: 'DESC' } as any,
    });
    let sequence = Math.floor(1000 + Math.random() * 9000);
    if (latest && String((latest as any)[column]).startsWith(base)) {
      const parsed = Number(String((latest as any)[column]).slice(base.length));
      if (Number.isFinite(parsed) && parsed > 0) {
        sequence = Math.min(9999, Math.floor(parsed) + 1);
      }
    }
    return `${base}${String(sequence).padStart(4, '0')}`;
  }

  private sanitizeDirection(value: unknown): TaxInvoiceDirection {
    if (value === undefined || value === null || value === '') return 'sales';
    if (!TAX_INVOICE_DIRECTIONS.includes(value as TaxInvoiceDirection)) {
      throw new BadRequestException(
        `direction must be one of: ${TAX_INVOICE_DIRECTIONS.join(', ')}`,
      );
    }
    return value as TaxInvoiceDirection;
  }

  private async findInvoice(orgId: string, id: string): Promise<TaxInvoice> {
    const invoice = await this.invoiceRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!invoice) throw new NotFoundException('Tax invoice not found');
    return invoice;
  }

  private async findEwayBill(orgId: string, id: string): Promise<EwayBill> {
    const ewb = await this.ewbRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!ewb) throw new NotFoundException('e-Way bill not found');
    return ewb;
  }

  private async findReturn(orgId: string, id: string): Promise<GstReturn> {
    const gstReturn = await this.returnRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!gstReturn) throw new NotFoundException('GST return not found');
    return gstReturn;
  }

  private async findItcEntry(orgId: string, id: string): Promise<ItcReconciliation> {
    const entry = await this.itcRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!entry) throw new NotFoundException('ITC entry not found');
    return entry;
  }

  /** GST date format used by GSTR-1 JSON, e.g. `29-11-2026`. */
  private gstDateLabel(date: string): string {
    const parsed = this.toDateString(date);
    if (!parsed) return '';
    const [year, month, day] = parsed.split('-');
    return `${day}-${month}-${year}`;
  }

  private periodBounds(period: string): { start: string; end: string; next: string } {
    const [year, month] = period.split('-').map((part) => Number(part));
    const start = `${period}-01`;
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const end = `${period}-${String(lastDay).padStart(2, '0')}`;
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    const next = `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
    return { start, end, next };
  }

  /**
   * A UUID that may be absent.
   *
   * `optionalUuid` in the shared validation helpers is an assertion: it
   * validates but returns nothing. This companion returns the validated
   * value (or `null`) so it can be written straight into a nullable
   * foreign-key column.
   */
  private nullableUuid(value: unknown, field: string): string | null {
    if (value === undefined || value === null || value === '') return null;
    optionalUuid(value, field);
    return String(value);
  }

  /**
   * The statutory due date of one form for one tax period.
   *
   * The offset and day come from `FILING_DUE_DAYS`; the resulting date is
   * clamped to the last day of the target month so a form due on the 31st
   * does not spill into the following month in February.
   */
  private filingDueDate(form: ComplianceForm, period: string): string {
    const rule = FILING_DUE_DAYS[form];
    if (!rule) {
      throw new BadRequestException(`No due-date rule is defined for ${form}`);
    }

    const [year, month] = period.split('-').map((part) => Number(part));
    const targetMonth = month + rule.month_offset;
    const targetYear = year + Math.floor((targetMonth - 1) / 12);
    const normalizedMonth = ((targetMonth - 1) % 12) + 1;

    const lastDay = new Date(Date.UTC(targetYear, normalizedMonth, 0)).getUTCDate();
    const day = Math.min(rule.day, lastDay);

    return `${targetYear}-${String(normalizedMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  /**
   * The signed payload block carried by the document QR.
   *
   * IMPORTANT SCOPE: this is the platform's own integrity marker, not the
   * GST portal's IRN QR. It lets a recipient verify that the payload they
   * hold is byte-identical to the one the workspace generated.
   */
  private buildDocumentQr(payloadDigest: string, payloadJson: string): string {
    const signature = createHash('sha256')
      .update(`${payloadDigest}:${payloadJson}`)
      .digest('hex')
      .slice(0, 32);

    return [
      `platform:indnetglobal`,
      `digest:${payloadDigest}`,
      `signature:${signature}`,
      `version:1`,
    ].join('\n');
  }

  private staticPeriod(period: unknown, fallback: Date): string {
    if (typeof period !== 'string' || !period.trim()) {
      return gst.taxPeriod(fallback);
    }
    const value = period.trim();
    if (!/^\d{4}-\d{2}$/.test(value)) {
      throw new BadRequestException('period must be formatted as YYYY-MM');
    }
    const month = Number(value.slice(5, 7));
    if (month < 1 || month > 12) {
      throw new BadRequestException('period month must be between 01 and 12');
    }
    return value;
  }

  // ============================================================
  // Summary
  // ============================================================

  async getSummary(orgId: string, _period?: string) {
    const [invoices, ewbills, itcEntries, returns] = await Promise.all([
      this.invoiceRepo.find({ where: { organization_id: orgId } }),
      this.ewbRepo.find({ where: { organization_id: orgId } }),
      this.itcRepo.find({ where: { organization_id: orgId } }),
      this.returnRepo.find({ where: { organization_id: orgId } }),
    ]);

    const issued = invoices.filter((inv) => inv.status === 'issued');
    const purchase = issued.filter((inv) => inv.direction === 'purchase');
    const sales = issued.filter((inv) => inv.direction === 'sales');
    const value = (rows: TaxInvoice[]) =>
      round2(rows.reduce((total, row) => total + Number(row.grand_total || 0), 0));

    const openVariance = itcEntries.filter(
      (entry) =>
        entry.resolved_at === null &&
        ITC_UNRESOLVED_STATUSES.includes(entry.match_status),
    );

    const returnsByStatus: Record<string, number> = {};
    for (const status of GST_RETURN_STATUSES) returnsByStatus[status] = 0;
    for (const row of returns) {
      returnsByStatus[row.status] = (returnsByStatus[row.status] || 0) + 1;
    }

    const filedReturns = returns
      .filter((row) => row.status === 'filed' && row.filed_at)
      .sort((a, b) => String(b.period).localeCompare(String(a.period)));
    const lastFiled = filedReturns.length ? filedReturns[0] : null;

    const generatedEwb = ewbills.filter((row) => row.status === 'generated');
    const now = Date.now();
    const expiringSoon = generatedEwb.filter(
      (row) =>
        row.valid_until &&
        new Date(row.valid_until).getTime() - now > 0 &&
        new Date(row.valid_until).getTime() - now <= 3 * 86400000,
    );

    return {
      invoices: {
        issued_count: issued.length,
        issued_value: value(issued),
        purchase_count: purchase.length,
        purchase_value: value(purchase),
        sales_count: sales.length,
        sales_value: value(sales),
        draft_count: invoices.filter((inv) => inv.status === 'draft').length,
        cancelled_count: invoices.filter((inv) => inv.status === 'cancelled').length,
        e_invoiced_count: issued.filter((inv) => Boolean(inv.irn)).length,
      },
      itc: {
        entries: itcEntries.length,
        open_variance: round2(
          openVariance.reduce(
            (total, entry) => total + Number(entry.variance || 0),
            0,
          ),
        ),
        itc_at_risk: round2(
          itcEntries
            .filter((entry) => entry.match_status === 'missing_in_portal')
            .reduce(
              (total, entry) => total + Number(entry.recorded_itc || 0),
              0,
            ),
        ),
        matched: itcEntries.filter((entry) => entry.match_status === 'matched')
          .length,
        unresolved: openVariance.length,
      },
      returns: {
        by_status: returnsByStatus,
        total: returns.length,
        last_filed_period: lastFiled ? lastFiled.period : null,
        last_filed_type: lastFiled ? lastFiled.return_type : null,
        last_filed_at: lastFiled ? lastFiled.filed_at : null,
      },
      eway_bills: {
        generated: generatedEwb.length,
        cancelled: ewbills.filter((row) => row.status === 'cancelled').length,
        expired: ewbills.filter((row) => row.status === 'expired').length,
        expiring_within_3_days: expiringSoon.length,
        total_distance_km: generatedEwb.reduce(
          (total, row) => total + Number(row.distance_km || 0),
          0,
        ),
      },
    };
  }

  // ============================================================
  // Tax profile
  // ============================================================

  /**
   * The tenant's tax registration profile.
   *
   * The profile is optional: a workspace that has not finished its GST
   * registration still gets a usable (empty) profile back so the settings
   * screen can render it, rather than a 404 that looks like a failure.
   */
  async getProfile(orgId: string): Promise<ComplianceTaxProfile | null> {
    return this.profileRepo.findOne({ where: { organization_id: orgId } });
  }

  /**
   * Creates or updates the tenant's tax registration profile.
   *
   * The GSTIN is validated (format *and* check digit) and the state code is
   * derived from it, because a profile whose GSTIN and state disagree
   * silently produces wrong place-of-supply on every invoice.
   */
  async upsertProfile(actor: any, body: any): Promise<ComplianceTaxProfile> {
    const orgId = actor?.organization_id ?? actor?.organizationId;
    if (!orgId) {
      throw new BadRequestException('No organization context on the principal');
    }

    requireFields(body as Record<string, any>, ['legal_name', 'gstin'], 'compliance profile');

    const legalName = requireString(body.legal_name, 'legal_name', {
      required: true,
      min: 2,
      max: 200,
    })!;
    const gstin = requireString(body.gstin, 'gstin', {
      required: true,
      min: GSTIN_LENGTH,
      max: GSTIN_LENGTH,
    })!;

    if (!gst.isValidGstin(gstin)) {
      throw new BadRequestException(
        'gstin is not a valid GSTIN (15 characters with a valid check digit)',
      );
    }

    const normalizedGstin = gst.normalizeGstin(gstin);
    const stateCode = gst.gstinStateCode(normalizedGstin) ?? '';
    const registrationType = requireEnum<string>(
      body.registration_type ?? 'regular',
      'registration_type',
      ['regular', 'composition', 'sez', 'casual', 'isd'],
    );

    const existing = await this.profileRepo.findOne({
      where: { organization_id: orgId },
    });

    const profile = existing
      ? this.profileRepo.create({
          ...existing,
          legal_name: legalName,
          trade_name: body.trade_name ?? existing.trade_name,
          gstin: normalizedGstin,
          pan: body.pan ?? gst.gstinPan(normalizedGstin) ?? existing.pan,
          state_code: stateCode,
          state_name: gst.stateName(stateCode) ?? existing.state_name,
          registration_type: registrationType,
          registered_address:
            body.registered_address ?? existing.registered_address,
          e_invoice_enabled:
            body.e_invoice_enabled === undefined
              ? existing.e_invoice_enabled
              : Boolean(body.e_invoice_enabled),
          e_invoice_threshold: Math.max(
            0,
            Number(
              body.e_invoice_threshold ?? existing.e_invoice_threshold ?? 0,
            ) || 0,
          ),
          eway_bill_enabled:
            body.eway_bill_enabled === undefined
              ? existing.eway_bill_enabled
              : Boolean(body.eway_bill_enabled),
          eway_bill_threshold: Math.max(
            0,
            Number(
              body.eway_bill_threshold ?? existing.eway_bill_threshold ?? 0,
            ) || 0,
          ),
          hsn_mandatory:
            body.hsn_mandatory === undefined
              ? existing.hsn_mandatory
              : Boolean(body.hsn_mandatory),
          einvoice_username:
            body.einvoice_username ?? existing.einvoice_username,
          gst_portal_reference:
            body.gst_portal_reference ?? existing.gst_portal_reference,
          notes: body.notes ?? existing.notes,
          updated_by: actor?.id ?? null,
        })
      : this.profileRepo.create({
          organization_id: orgId,
          legal_name: legalName,
          trade_name: body.trade_name ?? '',
          gstin: normalizedGstin,
          pan: body.pan ?? gst.gstinPan(normalizedGstin) ?? '',
          state_code: stateCode,
          state_name: gst.stateName(stateCode) ?? '',
          registration_type: registrationType,
          registered_address: body.registered_address ?? '',
          e_invoice_enabled:
            body.e_invoice_enabled === undefined
              ? true
              : Boolean(body.e_invoice_enabled),
          e_invoice_threshold: Math.max(
            0,
            Number(body.e_invoice_threshold ?? 0) || 0,
          ),
          eway_bill_enabled:
            body.eway_bill_enabled === undefined
              ? true
              : Boolean(body.eway_bill_enabled),
          eway_bill_threshold: Math.max(
            0,
            Number(body.eway_bill_threshold ?? EWAY_BILL_VALUE_THRESHOLD) ||
              EWAY_BILL_VALUE_THRESHOLD,
          ),
          hsn_mandatory:
            body.hsn_mandatory === undefined ? true : Boolean(body.hsn_mandatory),
          einvoice_username: body.einvoice_username ?? '',
          gst_portal_reference: body.gst_portal_reference ?? '',
          notes: body.notes ?? '',
          updated_by: actor?.id ?? null,
        });

    const saved = await this.profileRepo.save(profile);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: existing ? 'compliance.profile.updated' : 'compliance.profile.created',
      resource_type: 'compliance_tax_profile',
      resource_id: saved.id,
      metadata: { gstin: saved.gstin, state_code: saved.state_code },
    });

    return saved;
  }

  // ============================================================
  // GST split helper
  // ============================================================

  /**
   * Splits a taxable value into its tax heads.
   *
   * The split follows the GST place-of-supply rule: a supply inside the
   * supplier's own state is charged CGST + SGST (each half the rate), a
   * supply across states is charged IGST at the full rate. Compensation
   * cess is additional in both cases.
   */
  splitGst(
    taxableValue: number,
    gstRate: number,
    supplyType: 'intra' | 'inter',
    cessRate = 0,
  ): {
    taxable_value: number;
    cgst: number;
    sgst: number;
    igst: number;
    cess: number;
    total_tax: number;
    total: number;
    supply_type: 'intra' | 'inter';
    gst_rate: number;
    cess_rate: number;
  } {
    if (!Number.isFinite(Number(taxableValue)) || Number(taxableValue) < 0) {
      throw new BadRequestException('taxable_value must be a non-negative number');
    }
    if (!gst.isValidGstRate(gstRate)) {
      throw new BadRequestException('gst_rate must be between 0 and 100');
    }
    if (!Number.isFinite(Number(cessRate)) || Number(cessRate) < 0 || Number(cessRate) > 100) {
      throw new BadRequestException('cess_rate must be between 0 and 100');
    }

    const taxable = round2(Number(taxableValue));
    const rate = Number(gstRate);
    const cess = Number(cessRate) || 0;
    const interState = supplyType === 'inter';

    const grossTax = round2((taxable * rate) / 100);
    const cessAmount = round2((taxable * cess) / 100);

    let cgst = 0;
    let sgst = 0;
    let igst = 0;

    if (interState) {
      igst = grossTax;
    } else if (grossTax > 0) {
      // The half rate can leave an odd paise; it is deterministically put on
      // CGST so the two heads always sum to the full GST.
      const paise = Math.round(grossTax * 100);
      const half = Math.floor(paise / 2);
      cgst = (half + (paise - half * 2)) / 100;
      sgst = half / 100;
    }

    const totalTax = round2(cgst + sgst + igst + cessAmount);

    return {
      taxable_value: taxable,
      cgst: round2(cgst),
      sgst: round2(sgst),
      igst: round2(igst),
      cess: cessAmount,
      total_tax: totalTax,
      total: round2(taxable + totalTax),
      supply_type: interState ? 'inter' : 'intra',
      gst_rate: rate,
      cess_rate: cess,
    };
  }

  // ============================================================
  // HSN / SAC master
  // ============================================================

  /**
   * Lists the tenant's HSN (goods) and SAC (services) master.
   */
  async listHsnCodes(
    orgId: string,
    filters: { q?: string; supply_type?: string } = {},
  ): Promise<ComplianceHsnCode[]> {
    const query = this.hsnRepo
      .createQueryBuilder('hsn')
      .where('hsn.organization_id = :orgId', { orgId })
      .orderBy('hsn.code', 'ASC');

    const search = typeof filters.q === 'string' ? filters.q.trim() : '';
    if (search) {
      query.andWhere('(hsn.code ILIKE :search OR hsn.description ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    if (filters.supply_type) {
      const supplyType = requireEnum<string>(
        filters.supply_type,
        'supply_type',
        SUPPLY_TYPES as unknown as string[],
      ) as SupplyType;
      query.andWhere('hsn.supply_type = :supplyType', { supplyType });
    }

    return query.take(500).getMany();
  }

  /**
   * Adds an HSN/SAC code to the tenant's master.
   */
  async createHsnCode(actor: any, body: any): Promise<ComplianceHsnCode> {
    const orgId = actor?.organization_id ?? actor?.organizationId;
    if (!orgId) {
      throw new BadRequestException('No organization context on the principal');
    }

    requireFields(body as Record<string, any>, ['code'], 'HSN code');

    const code = requireString(body.code, 'code', {
      required: true,
      min: 2,
      max: 20,
    })!;

    if (!gst.isValidHsnSac(code)) {
      throw new BadRequestException(
        'code must be a valid HSN/SAC code of 4, 6 or 8 digits',
      );
    }

    const gstRate = Number(body.gst_rate ?? body.gstRate ?? 0);
    if (!gst.isValidGstRate(gstRate)) {
      throw new BadRequestException('gst_rate must be between 0 and 100');
    }

    const cessRate = Number(body.cess_rate ?? body.cessRate ?? 0);
    if (!Number.isFinite(cessRate) || cessRate < 0 || cessRate > 100) {
      throw new BadRequestException('cess_rate must be between 0 and 100');
    }

    const supplyType = requireEnum<string>(
      body.supply_type ?? body.supplyType ?? 'goods',
      'supply_type',
      SUPPLY_TYPES as unknown as string[],
    ) as SupplyType;

    const duplicate = await this.hsnRepo.findOne({
      where: { organization_id: orgId, code },
    });
    if (duplicate) {
      throw new ConflictException(`HSN code ${code} already exists`);
    }

    const hsn = this.hsnRepo.create({
      organization_id: orgId,
      code,
      description: body.description ?? '',
      gst_rate: gstRate,
      cess_rate: cessRate,
      supply_type: supplyType,
      reverse_charge: Boolean(body.reverse_charge ?? false),
      is_active: body.is_active === undefined ? true : Boolean(body.is_active),
      created_by: actor?.id ?? null,
    });

    const saved = await this.hsnRepo.save(hsn);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: 'compliance.hsn_created',
      resource_type: 'compliance_hsn_code',
      resource_id: saved.id,
      metadata: { code: saved.code, gst_rate: saved.gst_rate },
    });

    return saved;
  }

  /**
   * Updates an HSN/SAC code of the tenant's master.
   */
  async updateHsnCode(
    actor: any,
    id: string,
    body: any,
  ): Promise<ComplianceHsnCode> {
    const orgId = actor?.organization_id ?? actor?.organizationId;
    if (!orgId) {
      throw new BadRequestException('No organization context on the principal');
    }

    const hsn = await this.hsnRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!hsn) throw new NotFoundException('HSN code not found');

    if (body.gst_rate !== undefined || body.gstRate !== undefined) {
      const gstRate = Number(body.gst_rate ?? body.gstRate);
      if (!gst.isValidGstRate(gstRate)) {
        throw new BadRequestException('gst_rate must be between 0 and 100');
      }
      hsn.gst_rate = gstRate;
    }

    if (body.cess_rate !== undefined || body.cessRate !== undefined) {
      const cessRate = Number(body.cess_rate ?? body.cessRate);
      if (!Number.isFinite(cessRate) || cessRate < 0 || cessRate > 100) {
        throw new BadRequestException('cess_rate must be between 0 and 100');
      }
      hsn.cess_rate = cessRate;
    }

    if (body.description !== undefined) {
      hsn.description = requireString(body.description, 'description', { max: 300 }) ?? '';
    }
    if (body.supply_type !== undefined || body.supplyType !== undefined) {
      hsn.supply_type = requireEnum<string>(
        body.supply_type ?? body.supplyType,
        'supply_type',
        SUPPLY_TYPES as unknown as string[],
      ) as SupplyType;
    }
    if (body.reverse_charge !== undefined) {
      hsn.reverse_charge = Boolean(body.reverse_charge);
    }
    if (body.is_active !== undefined) {
      hsn.is_active = Boolean(body.is_active);
    }

    const saved = await this.hsnRepo.save(hsn);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: 'compliance.hsn_updated',
      resource_type: 'compliance_hsn_code',
      resource_id: saved.id,
      metadata: { code: saved.code },
    });

    return saved;
  }

  // ============================================================
  // Compliance documents (e-invoice, e-way bill, notes)
  // ============================================================

  /**
   * Generates a locally signed compliance document.
   *
   * IMPORTANT SCOPE: the platform is not a registered GSP. It produces the
   * payload, its integrity digest and a local reference; the statutory
   * registration number (IRN) is issued by the GST portal and is recorded
   * afterwards through `registerEInvoiceReference`.
   */
  async generateEInvoice(actor: any, body: any): Promise<ComplianceDocument> {
    const orgId = actor?.organization_id ?? actor?.organizationId;
    if (!orgId) {
      throw new BadRequestException('No organization context on the principal');
    }

    requireFields(body as Record<string, any>, ['doc_type'], 'compliance document');

    const docType = requireEnum<string>(
      body.doc_type ?? body.docType,
      'doc_type',
      COMPLIANCE_DOC_TYPES as unknown as string[],
    ) as ComplianceDocType;

    const org = await this.loadOwnOrganization(orgId);
    const profile = await this.profileRepo.findOne({
      where: { organization_id: orgId },
    });

    if (profile && !profile.e_invoice_enabled) {
      throw new BadRequestException(
        'E-invoicing is disabled for this workspace in the tax profile',
      );
    }

    const taxableValue = Number(body.taxable_value ?? body.taxableValue ?? 0);
    if (!Number.isFinite(taxableValue) || taxableValue < 0) {
      throw new BadRequestException('taxable_value must be a non-negative number');
    }

    const gstRate = Number(body.gst_rate ?? body.gstRate ?? 0);
    if (!gst.isValidGstRate(gstRate)) {
      throw new BadRequestException('gst_rate must be between 0 and 100');
    }

    const cessRate = Number(body.cess_rate ?? body.cessRate ?? 0);
    const buyerState =
      body.buyer_state_code ??
      body.buyerStateCode ??
      body.place_of_supply ??
      org.state_code ??
      '';
    const interState = gst.isInterState(org.state_code ?? '', String(buyerState));

    const split = gst.splitLineTax({
      taxable_value: taxableValue,
      gst_rate: gstRate,
      cess_rate: cessRate,
      state_code: org.state_code ?? '',
      buyer_state_code: String(buyerState),
    });

    const taxableAmount = round2(taxableValue);
    const placeOfSupplyCode =
      gst.resolveStateCode(String(buyerState)) ?? org.state_code ?? '';
    const payload = {
      version: 'GST-1.2',
      doc_type: docType,
      seller: {
        legal_name: profile?.legal_name ?? org.name,
        gstin: profile?.gstin ?? org.gstin ?? '',
        state_code: profile?.state_code ?? org.state_code ?? '',
      },
      buyer: {
        name: body.recipient_name ?? body.recipientName ?? '',
        gstin: body.recipient_gstin ?? body.recipientGstin ?? '',
      },
      place_of_supply: placeOfSupplyCode,
      invoice_number: body.invoice_number ?? body.invoiceNumber ?? '',
      invoice_date: this.toDateString(body.invoice_date ?? body.invoiceDate),
      taxable_value: taxableAmount,
      tax: {
        cgst: split.cgst,
        sgst: split.sgst,
        igst: split.igst,
        cess: split.cess,
      },
      total: round2(taxableAmount + split.total_tax),
      generated_by: 'workspace',
    };

    const payloadJson = JSON.stringify(payload);
    const payloadDigest = createHash('sha256').update(payloadJson).digest('hex');
    const docReference = `${docType.toUpperCase().replace(/_/g, '-')}-${Date.now()}-${randomBytes(3).toString('hex').toUpperCase()}`;

    const document = this.documentRepo.create({
      organization_id: orgId,
      doc_type: docType,
      doc_reference: docReference,
      status: 'generated',
      invoice_id: this.nullableUuid(body.invoice_id ?? body.invoiceId, 'invoice_id'),
      invoice_number: body.invoice_number ?? body.invoiceNumber ?? '',
      consignment_id: this.nullableUuid(
        body.consignment_id ?? body.consignmentId,
        'consignment_id',
      ),
      purchase_order_id: this.nullableUuid(
        body.purchase_order_id ?? body.purchaseOrderId,
        'purchase_order_id',
      ),
      recipient_gstin: gst.normalizeGstin(body.recipient_gstin ?? body.recipientGstin ?? ''),
      recipient_name: body.recipient_name ?? body.recipientName ?? '',
      place_of_supply_code: placeOfSupplyCode,
      place_of_supply_name: gst.stateName(placeOfSupplyCode) ?? '',
      taxable_value: taxableAmount,
      cgst_amount: split.cgst,
      sgst_amount: split.sgst,
      igst_amount: split.igst,
      cess_amount: split.cess,
      document_total: round2(taxableAmount + split.total_tax),
      payload_digest: payloadDigest,
      payload_json: payloadJson,
      signed_qr_code: this.buildDocumentQr(payloadDigest, payloadJson),
      valid_from: new Date(),
      created_by: actor?.id ?? null,
      creator_name: actor?.name ?? actor?.email ?? '',
    });

    const saved = await this.documentRepo.save(document);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: 'compliance.document_generated',
      resource_type: 'compliance_document',
      resource_id: saved.id,
      metadata: {
        doc_type: saved.doc_type,
        doc_reference: saved.doc_reference,
        inter_state: interState,
      },
    });

    void this.webhooks
      ?.dispatchEvent(orgId, 'compliance.document.generated', {
        document_id: saved.id,
        doc_type: saved.doc_type,
        doc_reference: saved.doc_reference,
      })
      .catch(() => undefined);

    return saved;
  }

  /**
   * Lists the tenant's compliance documents.
   */
  async listDocuments(
    orgId: string,
    filters: {
      doc_type?: string;
      status?: string;
      invoice_id?: string;
      consignment_id?: string;
      q?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: ComplianceDocument[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, Number(filters.page ?? 1) || 1);
    const limit = Math.min(Math.max(1, Number(filters.limit ?? 50) || 50), 200);

    const query = this.documentRepo
      .createQueryBuilder('doc')
      .where('doc.organization_id = :orgId', { orgId })
      .orderBy('doc.created_at', 'DESC');

    if (filters.doc_type) {
      query.andWhere('doc.doc_type = :docType', {
        docType: requireEnum<string>(
          filters.doc_type,
          'doc_type',
          COMPLIANCE_DOC_TYPES as unknown as string[],
        ),
      });
    }
    if (filters.status) {
      query.andWhere('doc.status = :status', {
        status: requireEnum<string>(filters.status, 'status', [
          'draft',
          'generated',
          'cancelled',
          'failed',
        ]),
      });
    }
    if (filters.invoice_id) {
      query.andWhere('doc.invoice_id = :invoiceId', {
        invoiceId: requireString(filters.invoice_id, 'invoice_id', { max: 64 })!,
      });
    }
    if (filters.consignment_id) {
      query.andWhere('doc.consignment_id = :consignmentId', {
        consignmentId: requireString(filters.consignment_id, 'consignment_id', {
          max: 64,
        })!,
      });
    }

    const search = typeof filters.q === 'string' ? filters.q.trim() : '';
    if (search) {
      query.andWhere(
        '(doc.doc_reference ILIKE :search OR doc.invoice_number ILIKE :search OR doc.recipient_name ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    const [items, total] = await query
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { items, total, page, limit };
  }

  /**
   * Reads a single compliance document of the tenant.
   */
  async getDocument(orgId: string, id: string): Promise<ComplianceDocument> {
    const document = await this.documentRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!document) throw new NotFoundException('Compliance document not found');
    return document;
  }

  /**
   * Records the portal reference of a generated document.
   *
   * The registration number is issued by the GST portal, not by this
   * platform; it is stored so the local ledger can be reconciled with the
   * portal and the document can be cancelled against the right reference.
   */
  async registerEInvoiceReference(
    actor: any,
    id: string,
    body: any,
  ): Promise<ComplianceDocument> {
    const orgId = actor?.organization_id ?? actor?.organizationId;
    if (!orgId) {
      throw new BadRequestException('No organization context on the principal');
    }

    requireFields(body as Record<string, any>, ['registered_irn'], 'document reference');

    const document = await this.getDocument(orgId, id);
    if (document.status === 'cancelled') {
      throw new ConflictException('A cancelled document cannot be registered');
    }

    const registeredIrn = requireString(body.registered_irn, 'registered_irn', {
      required: true,
      max: 100,
    })!;

    document.registered_irn = registeredIrn;
    document.ack_number = body.ack_number ?? body.ackNumber ?? document.ack_number;
    document.ack_date =
      optionalDate(body.ack_date ?? body.ackDate, 'ack_date') ?? document.ack_date;
    if (body.registered_ewb_number ?? body.registeredEwbNumber) {
      document.registered_ewb_number =
        body.registered_ewb_number ?? body.registeredEwbNumber;
    }
    if (document.status === 'draft' || document.status === 'failed') {
      document.status = 'generated';
    }

    const saved = await this.documentRepo.save(document);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: 'compliance.document_reference_registered',
      resource_type: 'compliance_document',
      resource_id: saved.id,
      metadata: { registered_irn: saved.registered_irn },
    });

    return saved;
  }

  /**
   * Cancels a generated compliance document.
   *
   * A cancelled document keeps its payload and digest: the record of what
   * was issued must survive its cancellation.
   */
  async cancelDocument(
    actor: any,
    id: string,
    body: any = {},
  ): Promise<ComplianceDocument> {
    const orgId = actor?.organization_id ?? actor?.organizationId;
    if (!orgId) {
      throw new BadRequestException('No organization context on the principal');
    }

    const document = await this.getDocument(orgId, id);
    if (document.status === 'cancelled') {
      throw new ConflictException('The document is already cancelled');
    }

    const reason = requireString(body?.reason, 'reason', {
      required: true,
      min: 3,
      max: 300,
    })!;

    document.status = 'cancelled';
    document.cancellation_date = new Date();
    document.cancellation_reason = reason;

    const saved = await this.documentRepo.save(document);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: 'compliance.document_cancelled',
      resource_type: 'compliance_document',
      resource_id: saved.id,
      metadata: { doc_reference: saved.doc_reference, reason },
    });

    void this.webhooks
      ?.dispatchEvent(orgId, 'compliance.document.cancelled', {
        document_id: saved.id,
        doc_reference: saved.doc_reference,
        reason,
      })
      .catch(() => undefined);

    return saved;
  }

  // ============================================================
  // Statutory filings
  // ============================================================

  /**
   * Lists the tenant's statutory filings.
   */
  async listFilings(
    orgId: string,
    filters: { form?: string; status?: string } = {},
  ): Promise<ComplianceFiling[]> {
    const query = this.filingRepo
      .createQueryBuilder('filing')
      .where('filing.organization_id = :orgId', { orgId })
      .orderBy('filing.period', 'DESC');

    if (filters.form) {
      query.andWhere('filing.form = :form', {
        form: requireEnum<string>(
          filters.form,
          'form',
          COMPLIANCE_FORMS as unknown as string[],
        ),
      });
    }
    if (filters.status) {
      query.andWhere('filing.status = :status', {
        status: requireEnum<string>(filters.status, 'status', [
          'not_started',
          'draft',
          'filed',
          'late_filed',
        ]),
      });
    }

    return query.take(500).getMany();
  }

  /**
   * Creates or updates the filing record of one form and period.
   */
  async upsertFiling(actor: any, body: any): Promise<ComplianceFiling> {
    const orgId = actor?.organization_id ?? actor?.organizationId;
    if (!orgId) {
      throw new BadRequestException('No organization context on the principal');
    }

    requireFields(body as Record<string, any>, ['form', 'period'], 'filing');

    const form = requireEnum<string>(
      body.form,
      'form',
      COMPLIANCE_FORMS as unknown as string[],
    ) as ComplianceForm;

    const period = this.staticPeriod(body.period, new Date());

    const status = requireEnum<string>(
      body.status ?? 'not_started',
      'status',
      ['not_started', 'draft', 'filed', 'late_filed'],
    ) as FilingStatus;

    const dueDate = this.filingDueDate(form, period);
    const filedAt = optionalDate(body.filed_at ?? body.filedAt, 'filed_at');

    if (status === 'filed' && !filedAt) {
      throw new BadRequestException('filed_at is required when a filing is marked filed');
    }

    const existing = await this.filingRepo.findOne({
      where: { organization_id: orgId, form, period },
    });

    const filing = existing
      ? this.filingRepo.create({
          ...existing,
          status,
          summary_json:
            body.summary_json ?? body.summaryJson ?? existing.summary_json,
          total_taxable_value: Number(
            body.total_taxable_value ?? body.totalTaxableValue ?? existing.total_taxable_value ?? 0,
          ) || 0,
          total_tax_paid:
            Number(body.total_tax_paid ?? body.totalTaxPaid ?? existing.total_tax_paid ?? 0) || 0,
          filed_at: filedAt ?? existing.filed_at,
          acknowledgement_number:
            body.acknowledgement_number ??
            body.acknowledgementNumber ??
            existing.acknowledgement_number,
          notes: body.notes ?? existing.notes,
          updated_by: actor?.id ?? null,
        })
      : this.filingRepo.create({
          organization_id: orgId,
          form,
          period,
          due_date: dueDate,
          status,
          summary_json: body.summary_json ?? body.summaryJson ?? '',
          total_taxable_value:
            Number(body.total_taxable_value ?? body.totalTaxableValue ?? 0) || 0,
          total_tax_paid:
            Number(body.total_tax_paid ?? body.totalTaxPaid ?? 0) || 0,
          filed_at: filedAt,
          acknowledgement_number:
            body.acknowledgement_number ?? body.acknowledgementNumber ?? '',
          notes: body.notes ?? '',
          updated_by: actor?.id ?? null,
        });

    const saved = await this.filingRepo.save(filing);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: existing ? 'compliance.filing_updated' : 'compliance.filing_created',
      resource_type: 'compliance_filing',
      resource_id: saved.id,
      metadata: { form: saved.form, period: saved.period, status: saved.status },
    });

    return saved;
  }

  /**
   * The filing calendar of the tenant.
   *
   * Every supported form gets an entry for the current and the previous
   * period, with the statutory due date and the filing state. Forms that
   * have no record yet are reported as `not_started` rather than being
   * omitted, so the calendar is a complete checklist.
   */
  async getFilingCalendar(orgId: string): Promise<{
    entries: Array<{
      form: ComplianceForm;
      period: string;
      due_date: string;
      status: FilingStatus;
      days_remaining: number;
      overdue: boolean;
      filed_at: Date | null;
      acknowledgement_number: string;
    }>;
    overdue_count: number;
    upcoming_count: number;
  }> {
    const filings = await this.filingRepo.find({
      where: { organization_id: orgId },
    });

    const byKey = new Map<string, ComplianceFiling>();
    for (const filing of filings) byKey.set(`${filing.form}|${filing.period}`, filing);

    const now = new Date();
    const periods = [
      gst.taxPeriod(now),
      gst.taxPeriod(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
    ];

    const entries: Array<{
      form: ComplianceForm;
      period: string;
      due_date: string;
      status: FilingStatus;
      days_remaining: number;
      overdue: boolean;
      filed_at: Date | null;
      acknowledgement_number: string;
    }> = [];

    for (const period of periods) {
      for (const form of COMPLIANCE_FORMS) {
        const dueDate = this.filingDueDate(form, period);
        const filing = byKey.get(`${form}|${period}`);
        const status: FilingStatus = filing?.status ?? 'not_started';

        const due = new Date(`${dueDate}T00:00:00.000Z`);
        const diffMs = due.getTime() - now.getTime();
        const daysRemaining = Math.ceil(diffMs / 86_400_000);

        entries.push({
          form,
          period,
          due_date: dueDate,
          status,
          days_remaining: daysRemaining,
          overdue:
            status !== 'filed' && status !== 'late_filed' && daysRemaining < 0,
          filed_at: filing?.filed_at ?? null,
          acknowledgement_number: filing?.acknowledgement_number ?? '',
        });
      }
    }

    entries.sort((left, right) => {
      if (left.due_date !== right.due_date) {
        return left.due_date < right.due_date ? -1 : 1;
      }
      return left.form < right.form ? -1 : 1;
    });

    return {
      entries,
      overdue_count: entries.filter((entry) => entry.overdue).length,
      upcoming_count: entries.filter(
        (entry) => !entry.overdue && entry.days_remaining <= 7 && entry.status === 'not_started',
      ).length,
    };
  }

  // ============================================================
  // Tax invoices
  // ============================================================

  async listInvoices(
    orgId: string,
    filters: { status?: string; direction?: string; q?: string } = {},
  ) {
    const qb = this.invoiceRepo
      .createQueryBuilder('i')
      .where('i.organization_id = :orgId', { orgId });
    if (filters.status && TAX_INVOICE_STATUSES.includes(filters.status as TaxInvoiceStatus)) {
      qb.andWhere('i.status = :status', { status: filters.status });
    }
    if (
      filters.direction &&
      TAX_INVOICE_DIRECTIONS.includes(filters.direction as TaxInvoiceDirection)
    ) {
      qb.andWhere('i.direction = :direction', { direction: filters.direction });
    }
    if (filters.q && filters.q.trim()) {
      const pattern = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(i.invoice_number) LIKE :pattern OR LOWER(i.counterparty_name) LIKE :pattern OR LOWER(i.counterparty_gstin) LIKE :pattern OR LOWER(i.place_of_supply) LIKE :pattern)',
        { pattern },
      );
    }
    return qb.orderBy('i.invoice_date', 'DESC').addOrderBy('i.created_at', 'DESC').take(200).getMany();
  }

  async getInvoice(orgId: string, id: string) {
    const invoice = await this.findInvoice(orgId, id);
    const [eways, itcEntries] = await Promise.all([
      this.ewbRepo.find({
        where: { organization_id: orgId, tax_invoice_id: id },
        order: { created_at: 'DESC' },
      }),
      this.itcRepo.find({
        where: { organization_id: orgId, tax_invoice_id: id },
        order: { created_at: 'DESC' },
      }),
    ]);
    return {
      invoice,
      totals: {
        taxable_total: invoice.taxable_total,
        cgst_total: invoice.cgst_total,
        sgst_total: invoice.sgst_total,
        igst_total: invoice.igst_total,
        cess_total: invoice.cess_total,
        grand_total: invoice.grand_total,
      },
      eway_bills: eways,
      itc_entries: itcEntries,
    };
  }

  /**
   * Resolve one body into validated lines plus tax. Shared by the persistence
   * path and the read-only live preview so both compute identical numbers.
   */
  private async resolveInvoiceDraft(
    orgId: string,
    body: DraftInvoiceInput,
    org?: OwnOrganization,
  ): Promise<{
    direction: TaxInvoiceDirection;
    counterparty_name: string;
    lines: TaxInvoiceLine[];
    totals: ReturnType<typeof gst.computeInvoiceTotals>;
    seller_state_code: string | null;
    buyer_state_code: string | null;
    place_of_supply: string;
    inter_state: boolean;
    warnings: string[];
  }> {
    requireFields(body, ['counterparty_name']);
    const direction = this.sanitizeDirection(body.direction);
    const counterpartyName = requireString(
      body.counterparty_name,
      'counterparty_name',
      { min: 2, max: 300 },
    )!;

    const counterpartyGstin = body.counterparty_gstin
      ? gst.normalizeGstin(body.counterparty_gstin)
      : null;
    if (counterpartyGstin && !gst.isValidGstin(counterpartyGstin)) {
      throw new BadRequestException(
        'counterparty_gstin failed the GSTIN format and checksum validation',
      );
    }

    const ownOrg = org || (await this.loadOwnOrganization(orgId));
    const counterpartyState = counterpartyGstin
      ? gst.gstinStateCode(counterpartyGstin)
      : null;

    // Place of supply decides IGST vs CGST/SGST: for a sale it is the buyer's
    // state, for a purchase it is our own delivery state.
    const candidates =
      direction === 'sales'
        ? [body.place_of_supply, body.buyer_state_code, counterpartyState, ownOrg.state_code]
        : [body.place_of_supply, body.buyer_state_code, ownOrg.state_code, counterpartyState];
    const supplyState = candidates
      .map((candidate) => gst.resolveStateCode(candidate))
      .find((code): code is string => Boolean(code));
    if (!supplyState) {
      throw new BadRequestException(
        'place_of_supply is required: supply a state label such as "27 - Maharashtra" or "27"',
      );
    }

    const sellerState =
      direction === 'sales' ? ownOrg.state_code || supplyState : counterpartyState || supplyState;
    const buyerState =
      direction === 'sales' ? counterpartyState || supplyState : ownOrg.state_code || supplyState;

    const lines: TaxInvoiceLine[] = [];
    const rawLines = Array.isArray(body.lines) ? body.lines : [];
    if (rawLines.length === 0) {
      throw new BadRequestException('At least one invoice line item is required');
    }
    if (rawLines.length > MAX_LINES) {
      throw new BadRequestException(`An invoice may carry at most ${MAX_LINES} line items`);
    }

    const warnings: string[] = [];
    rawLines.slice(0, MAX_LINES).forEach((line, index) => {
      const label = `lines[${index}]`;
      const description = requireString(line?.description, `${label}.description`, {
        min: 2,
        max: 300,
      })!;
      const hsnSac = requireString(line?.hsn_sac, `${label}.hsn_sac`, {
        min: 4,
        max: 8,
        required: true,
      })!;
      if (!gst.isValidHsnSac(hsnSac)) {
        throw new BadRequestException(
          `${label}.hsn_sac must be a 4, 6 or 8 digit HSN/SAC code`,
        );
      }
      const quantity = requireNumber(line?.quantity ?? 1, `${label}.quantity`, {
        min: 0,
        max: 100_000_000,
      })!;
      const unitPrice = requireNumber(line?.unit_price, `${label}.unit_price`, {
        min: 0,
        max: 1_000_000_000,
        required: true,
      })!;
      const gstRate = requireNumber(line?.gst_rate, `${label}.gst_rate`, {
        min: 0,
        max: 28,
        required: true,
      })!;
      if (!gst.isValidGstRate(gstRate)) {
        throw new BadRequestException(
          `${label}.gst_rate must be one of: ${gst.GST_RATE_SLABS.join(', ')}`,
        );
      }
      const cessRate = requireNumber(line?.cess_rate ?? 0, `${label}.cess_rate`, {
        min: 0,
        max: 5,
      })!;

      const taxableValue = round2(quantity * unitPrice);
      const split = gst.splitLineTax({
        taxable_value: taxableValue,
        gst_rate: gstRate,
        cess_rate: cessRate,
        state_code: sellerState || supplyState,
        buyer_state_code: buyerState || supplyState,
      });
      const unit = requireString(line?.unit ?? 'pcs', `${label}.unit`, {
        min: 1,
        max: 30,
      })!;

      lines.push({
        description,
        hsn_sac: hsnSac,
        quantity: round2(quantity),
        unit: unit || 'pcs',
        unit_price: round2(unitPrice),
        taxable_value: taxableValue,
        cgst_amount: split.cgst,
        sgst_amount: split.sgst,
        igst_amount: split.igst,
        cess_amount: split.cess,
        total: round2(taxableValue + split.total_tax),
      });
    });

    if (!counterpartyGstin) {
      warnings.push(
        direction === 'sales'
          ? 'Buyer GSTIN is missing: the e-invoice will be rejected by the IRP without it'
          : 'Supplier GSTIN is missing: input tax credit on this bill is not verifiable',
      );
    }
    if (!ownOrg.gstin) {
      warnings.push(
        'Your organization GSTIN is not configured: the invoice cannot be issued with an IRN',
      );
    }

    return {
      direction,
      counterparty_name: counterpartyName,
      lines,
      totals: gst.computeInvoiceTotals(lines),
      seller_state_code: sellerState,
      buyer_state_code: buyerState,
      place_of_supply: gst.placeOfSupplyLabel(supplyState),
      inter_state: gst.isInterState(sellerState, buyerState),
      warnings,
    };
  }

  /** Pure tax computation for the UI's live preview — never writes. */
  async previewInvoice(orgId: string, body: DraftInvoiceInput) {
    const draft = await this.resolveInvoiceDraft(orgId, body);
    const org = await this.loadOwnOrganization(orgId);
    return {
      direction: draft.direction,
      place_of_supply: draft.place_of_supply,
      seller_state_code: draft.seller_state_code,
      buyer_state_code: draft.buyer_state_code,
      inter_state: draft.inter_state,
      lines: draft.lines.map((line, index) => ({
        ...line,
        sl_no: index + 1,
      })),
      totals: draft.totals,
      gst_summary: {
        cgst: draft.totals.cgst_total,
        sgst: draft.totals.sgst_total,
        igst: draft.totals.igst_total,
        cess: draft.totals.cess_total,
        tax_mode: draft.inter_state ? 'IGST' : 'CGST + SGST',
      },
      validation: {
        counterparty_gstin_valid: Boolean(
          body?.counterparty_gstin && gst.isValidGstin(body.counterparty_gstin),
        ),
        seller_gstin: org.gstin,
        eway_bill_required: gst.ewayBillRequired(draft.totals.grand_total, 0),
        value_threshold: gst.EWAY_BILL_VALUE_THRESHOLD,
      },
      warnings: draft.warnings,
    };
  }

  async createInvoice(actor: any, body: DraftInvoiceInput): Promise<TaxInvoice> {
    const orgId = actor.organization_id;
    if (body?.source_po_id) optionalUuid(body.source_po_id, 'source_po_id');
    const draft = await this.resolveInvoiceDraft(orgId, body);
    const invoiceDate = this.toDateString(body?.invoice_date) || new Date().toISOString().slice(0, 10);
    const dueDate = this.toDateString(body?.due_date);
    const invoiceNumber = await this.nextDocumentNumber(
      this.invoiceRepo,
      orgId,
      'invoice_number',
      draft.direction === 'sales' ? 'INV' : 'PUR',
    );

    const saved = await this.invoiceRepo.save(
      this.invoiceRepo.create({
        organization_id: orgId,
        invoice_number: invoiceNumber,
        direction: draft.direction,
        counterparty_name: draft.lines.length
          ? requireString(body.counterparty_name, 'counterparty_name', {
              min: 2,
              max: 300,
            })!
          : '',
        counterparty_gstin: body.counterparty_gstin
          ? gst.normalizeGstin(body.counterparty_gstin)
          : null,
        place_of_supply: draft.place_of_supply,
        invoice_date: invoiceDate,
        due_date: dueDate,
        lines: draft.lines,
        currency: String(body.currency || 'INR')
          .trim()
          .toUpperCase()
          .slice(0, 10),
        taxable_total: draft.totals.taxable_total,
        cgst_total: draft.totals.cgst_total,
        sgst_total: draft.totals.sgst_total,
        igst_total: draft.totals.igst_total,
        cess_total: draft.totals.cess_total,
        grand_total: draft.totals.grand_total,
        status: 'draft',
        source_po_id: body.source_po_id || null,
        linked_payment_reference: body.linked_payment_reference
          ? String(body.linked_payment_reference).trim().slice(0, 120)
          : null,
        notes: String(body.notes || '').trim().slice(0, 2000),
        created_by: actor?.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: 'compliance.tax_invoice_create',
      resource_type: 'compliance_tax_invoice',
      resource_id: saved.id,
      metadata: {
        invoice_number: saved.invoice_number,
        direction: saved.direction,
        counterparty_name: saved.counterparty_name,
        grand_total: saved.grand_total,
        lines: saved.lines.length,
      },
    });

    return saved;
  }

  async issueInvoice(actor: any, id: string): Promise<TaxInvoice> {
    const orgId = actor.organization_id;
    const invoice = await this.findInvoice(orgId, id);
    if (!TAX_INVOICE_TRANSITIONS[invoice.status].includes('issued')) {
      throw new ConflictException(
        `A tax invoice in status ${invoice.status} cannot be issued`,
      );
    }

    const org = await this.loadOwnOrganization(orgId);
    const sellerGstin = this.ownGstin(org, 'issue an e-invoice');
    const buyerGstin = invoice.counterparty_gstin
      ? gst.normalizeGstin(invoice.counterparty_gstin)
      : '';
    if (!buyerGstin) {
      throw new BadRequestException(
        'The IRP requires a buyer GSTIN to issue this tax invoice',
      );
    }
    if (!gst.isValidGstin(buyerGstin)) {
      throw new BadRequestException(
        'counterparty_gstin failed the GSTIN format and checksum validation',
      );
    }

    const issuedAt = new Date();
    const irn = gst.generateIrn({
      invoice_number: invoice.invoice_number,
      seller_gstin: sellerGstin,
      buyer_gstin: buyerGstin,
      financial_year: gst.financialYear(new Date(`${invoice.invoice_date}T00:00:00Z`)),
      invoice_date: invoice.invoice_date,
      grand_total: invoice.grand_total,
    });
    const ackNumber = gst.generateAckNumber(`${orgId}|${invoice.id}|${irn}`);

    invoice.irn = irn;
    invoice.ack_number = ackNumber;
    invoice.irn_generated_at = issuedAt;
    invoice.ack_generated_at = issuedAt;
    invoice.status = 'issued';
    invoice.version += 1;
    const saved = await this.invoiceRepo.save(invoice);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: 'compliance.tax_invoice_issue',
      resource_type: 'compliance_tax_invoice',
      resource_id: saved.id,
      metadata: {
        invoice_number: saved.invoice_number,
        irn: saved.irn,
        ack_number: saved.ack_number,
        grand_total: saved.grand_total,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'compliance.tax_invoice.issued', {
      invoice_id: saved.id,
      invoice_number: saved.invoice_number,
      direction: saved.direction,
      irn: saved.irn,
      ack_number: saved.ack_number,
      counterparty_gstin: saved.counterparty_gstin,
      grand_total: saved.grand_total,
      invoice_date: saved.invoice_date,
    });

    return saved;
  }

  async cancelInvoice(actor: any, id: string, reason?: string): Promise<TaxInvoice> {
    const orgId = actor.organization_id;
    const invoice = await this.findInvoice(orgId, id);
    const cleanReason = requireString(reason, 'reason', {
      min: 5,
      max: 500,
      required: true,
    })!;
    if (invoice.status !== 'issued') {
      throw new ConflictException(
        `Only an issued tax invoice can be cancelled; this one is ${invoice.status}`,
      );
    }

    invoice.status = 'cancelled';
    invoice.notes = `${invoice.notes ? `${invoice.notes}\n` : ''}Cancelled: ${cleanReason}`.slice(
      0,
      4000,
    );
    invoice.version += 1;
    const saved = await this.invoiceRepo.save(invoice);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: 'compliance.tax_invoice_cancel',
      resource_type: 'compliance_tax_invoice',
      resource_id: saved.id,
      metadata: { invoice_number: saved.invoice_number, reason: cleanReason },
    });

    await this.webhooks?.dispatchEvent(orgId, 'compliance.tax_invoice.cancelled', {
      invoice_id: saved.id,
      invoice_number: saved.invoice_number,
      direction: saved.direction,
      irn: saved.irn,
      reason: cleanReason,
      grand_total: saved.grand_total,
    });

    return saved;
  }

  /** Build the NIC / GSP e-invoice v1.03 payload for one tax invoice. */
  async buildEInvoicePayload(orgId: string, id: string) {
    const invoice = await this.findInvoice(orgId, id);
    const org = await this.loadOwnOrganization(orgId);
    const lines = Array.isArray(invoice.lines) ? invoice.lines : [];
    const isSales = invoice.direction === 'sales';
    const sellerCounterparty = isSales ? org : null;
    const buyerCounterparty = isSales ? null : org;

    const sellerGstin = isSales
      ? org.gstin
      : invoice.counterparty_gstin
        ? gst.normalizeGstin(invoice.counterparty_gstin)
        : null;
    const buyerGstin = isSales
      ? invoice.counterparty_gstin
        ? gst.normalizeGstin(invoice.counterparty_gstin)
        : null
      : org.gstin;

    const sellerStateCode =
      gst.resolveStateCode(sellerGstin) ||
      (isSales ? org.state_code : gst.resolveStateCode(invoice.place_of_supply));
    const buyerStateCode =
      gst.resolveStateCode(buyerGstin) ||
      gst.resolveStateCode(invoice.place_of_supply) ||
      (isSales ? gst.resolveStateCode(invoice.counterparty_gstin) : org.state_code);

    const sellerName = isSales
      ? org.name || 'Seller'
      : invoice.counterparty_name || 'Seller';
    const buyerName = isSales
      ? invoice.counterparty_name || 'Buyer'
      : org.name || 'Buyer';

    const warnings: string[] = [];
    if (!buyerGstin) {
      warnings.push('BuyerDtls.Gstin is required by the IRP and is missing');
    } else if (!gst.isValidGstin(buyerGstin)) {
      warnings.push('BuyerDtls.Gstin fails the GSTIN checksum validation');
    }
    if (!sellerGstin) {
      warnings.push('SellerDtls.Gstin is required by the IRP and is missing');
    } else if (!gst.isValidGstin(sellerGstin)) {
      warnings.push('SellerDtls.Gstin fails the GSTIN checksum validation');
    }
    if (!sellerCounterparty && isSales && !(org as any).authorized_display) {
      // no-op guard keeps shape stable when the org profile has no name
    }
    if (invoice.status !== 'issued') {
      warnings.push(
        `The invoice is still ${invoice.status}: the IRP only accepts issued documents with a valid IRN`,
      );
    }
    if (Number(invoice.grand_total || 0) <= 0) {
      warnings.push('ValDtls.TotInvVal must be greater than zero');
    }

    const partyDetails = (input: {
      gstin: string | null;
      name: string;
      address: string | null;
      city: string | null;
      pin: string | null;
      phone: string | null;
      email: string | null;
      stateCode: string | null;
      fromOrganization: boolean;
    }) => ({
      gstin: input.gstin || '',
      LglNm: input.name,
      TrdNm: input.name,
      Addr1: input.address || (input.fromOrganization ? '' : ''),
      Addr2: input.city || '',
      Loc: input.city || (input.stateCode ? gst.stateName(input.stateCode) : '') || '',
      Pin: input.pin || '0',
      Stcd: input.stateCode || '',
      Ph: input.phone || '',
      Em: input.email || '',
    });

    const sellerDetails = partyDetails({
      gstin: sellerGstin,
      name: sellerName,
      address: isSales ? org.address : null,
      city: isSales ? org.city : null,
      pin: isSales ? org.pin_code : null,
      phone: isSales ? org.phone : null,
      email: isSales ? org.email : null,
      stateCode: sellerStateCode,
      fromOrganization: isSales,
    });
    const buyerDetails = partyDetails({
      gstin: buyerGstin,
      name: buyerName,
      address: isSales ? null : org.address,
      city: isSales ? null : org.city,
      pin: isSales ? null : org.pin_code,
      phone: isSales ? null : org.phone,
      email: isSales ? null : org.email,
      stateCode: buyerStateCode,
      fromOrganization: !isSales,
    });

    const supplyType = buyerStateCode === '96' ? 'EXPWP' : 'B2B';
    const payload = {
      version: '1.03',
      TranDtls: {
        TaxSch: 'GST',
        gstin: sellerGstin || '',
        SupTyp: supplyType,
        RegRev: 'N',
        EcmGstin: null,
        IgstOnIntra: 'N',
      },
      DocDtls: {
        Typ: EWAY_DOC_TYPE_CODES[invoice.direction] || 'INV',
        No: invoice.invoice_number,
        Dt: this.gstDateLabel(invoice.invoice_date),
      },
      SellerDtls: sellerDetails,
      BuyerDtls: buyerDetails,
      DispDtls: { Nm: buyerDetails.TrdNm },
      ShipDtls: {
        gstin: buyerDetails.gstin,
        LglNm: buyerDetails.LglNm,
        Addr1: buyerDetails.Addr1,
        Addr2: buyerDetails.Addr2,
        Loc: buyerDetails.Loc,
        Pin: buyerDetails.Pin,
        Stcd: buyerDetails.Stcd,
      },
      ItemList: lines.map((line, index) => ({
        SlNo: index + 1,
        PrdDesc: line.description,
        IsServc: Number(line.hsn_sac) >= 998 ? 'Y' : 'N',
        HsnCd: line.hsn_sac,
        Qty: Number(line.quantity || 0),
        Unit: line.unit,
        UnitPrice: round2(Number(line.unit_price || 0)),
        TotAmt: round2(Number(line.taxable_value || 0)),
        Discount: 0,
        AssAmt: round2(Number(line.taxable_value || 0)),
        GstRt: 0,
        CgstAmt: round2(Number(line.cgst_amount || 0)),
        SgstAmt: round2(Number(line.sgst_amount || 0)),
        IgstAmt: round2(Number(line.igst_amount || 0)),
        CesAmt: round2(Number(line.cess_amount || 0)),
        TotItemVal: round2(Number(line.total || 0)),
        Bchdtl: null,
        AttribDtls: [],
      })),
      ValDtls: {
        AssVal: round2(Number(invoice.taxable_total || 0)),
        CgstVal: round2(Number(invoice.cgst_total || 0)),
        SgstVal: round2(Number(invoice.sgst_total || 0)),
        IgstVal: round2(Number(invoice.igst_total || 0)),
        CesVal: round2(Number(invoice.cess_total || 0)),
        StCesVal: 0,
        Discount: 0,
        TotInvVal: round2(Number(invoice.grand_total || 0)),
        RndOff: round2(
          Number(invoice.grand_total || 0) -
            (Number(invoice.taxable_total || 0) +
              Number(invoice.cgst_total || 0) +
              Number(invoice.sgst_total || 0) +
              Number(invoice.igst_total || 0) +
              Number(invoice.cess_total || 0)),
        ),
      },
      PayDtls: {
        Nm: 'Account Transfer',
        Accdet: invoice.linked_payment_reference || '',
        Mode: 'Credit',
        FinInsBr: '',
        PayTerm: '',
        CrTrn: '',
        CrDr: 'C',
        PaidAmt: 0,
        PayDue: invoice.due_date ? this.gstDateLabel(invoice.due_date) : '',
        PayInstr: '',
      },
      RefDtls: {
        DocPerd: '',
        PrecDocRef: '',
        PrecDocDt: '',
        ContrRef: '',
        ExtRef: '',
        ProjRef: '',
        PORef: invoice.source_po_id || invoice.invoice_number,
        PORefDt: this.gstDateLabel(invoice.invoice_date),
      },
    };

    return {
      invoice_id: invoice.id,
      invoice_number: invoice.invoice_number,
      irn: invoice.irn,
      status: invoice.status,
      direction: invoice.direction,
      payload,
      warnings,
      ready_to_submit: warnings.length === 0,
    };
  }

  // ============================================================
  // e-Way bills
  // ============================================================

  async listEWayBills(orgId: string, filters: { status?: string } = {}) {
    const qb = this.ewbRepo
      .createQueryBuilder('e')
      .where('e.organization_id = :orgId', { orgId });
    if (filters.status && EWAY_BILL_STATUSES.includes(filters.status as EwayBillStatus)) {
      qb.andWhere('e.status = :status', { status: filters.status });
    }
    return qb
      .orderBy('e.created_at', 'DESC')
      .take(200)
      .getMany();
  }

  async generateEWayBill(
    actor: any,
    invoiceId: string,
    body: {
      transport_mode?: string;
      transporter_name?: string;
      transporter_gstin?: string;
      vehicle_number?: string;
      distance_km?: number;
      from_location?: string;
      from_gstin?: string;
      to_location?: string;
      to_gstin?: string;
      notes?: string;
    } = {},
  ): Promise<EwayBill> {
    const orgId = actor.organization_id;
    const invoice = await this.findInvoice(orgId, invoiceId);
    if (invoice.status !== 'issued') {
      throw new ConflictException(
        'An e-Way bill can only be generated against an issued tax invoice',
      );
    }

    const distanceKm = Math.round(
      requireNumber(body.distance_km, 'distance_km', {
        min: 1,
        max: 30000,
        required: true,
      })!,
    );
    const required = gst.ewayBillRequired(invoice.grand_total, distanceKm);
    if (!required) {
      throw new BadRequestException(
        `An e-Way bill is not required: the consignment value is below the Rs ${gst.EWAY_BILL_VALUE_THRESHOLD.toLocaleString('en-IN')} threshold and the distance is under ${gst.EWAY_BILL_EXEMPT_DISTANCE_KM} km`,
      );
    }

    const transportMode = requireEnum(
      body.transport_mode || 'road',
      'transport_mode',
      EWAY_BILL_TRANSPORT_MODES,
    );
    const transporterName = requireString(body.transporter_name, 'transporter_name', {
      min: 2,
      max: 200,
      required: true,
    })!;
    const transporterGstin = body.transporter_gstin
      ? gst.normalizeGstin(body.transporter_gstin)
      : null;
    if (transporterGstin && !gst.isValidGstin(transporterGstin)) {
      throw new BadRequestException(
        'transporter_gstin failed the GSTIN format and checksum validation',
      );
    }
    const vehicleNumber = body.vehicle_number
      ? String(body.vehicle_number).trim().toUpperCase().slice(0, 40)
      : null;
    if (vehicleNumber && !/^[A-Z0-9- ]{4,40}$/.test(vehicleNumber)) {
      throw new BadRequestException(
        'vehicle_number must be a valid registration number, e.g. MH12AB1234',
      );
    }

    const org = await this.loadOwnOrganization(orgId);
    const existing = await this.ewbRepo.findOne({
      where: { organization_id: orgId, tax_invoice_id: invoice.id, status: 'generated' },
    });
    if (existing) {
      throw new ConflictException(
        `e-Way bill ${existing.ewb_number} is already active for invoice ${invoice.invoice_number}`,
      );
    }

    const isSales = invoice.direction === 'sales';
    const fromLocation = body.from_location
      ? String(body.from_location).trim().slice(0, 200)
      : org.city || org.state || '';
    const fromGstin = body.from_gstin
      ? gst.normalizeGstin(body.from_gstin)
      : isSales
        ? org.gstin
        : invoice.counterparty_gstin || null;
    const toLocation = body.to_location
      ? String(body.to_location).trim().slice(0, 200)
      : invoice.place_of_supply || '';
    const toGstin = body.to_gstin
      ? gst.normalizeGstin(body.to_gstin)
      : isSales
        ? invoice.counterparty_gstin || null
        : org.gstin;
    if (fromGstin && !gst.isValidGstin(fromGstin)) {
      throw new BadRequestException(
        'from_gstin failed the GSTIN format and checksum validation',
      );
    }
    if (toGstin && !gst.isValidGstin(toGstin)) {
      throw new BadRequestException(
        'to_gstin failed the GSTIN format and checksum validation',
      );
    }

    const generatedAt = new Date();
    const ewbNumber = await this.nextDocumentNumber(
      this.ewbRepo,
      orgId,
      'ewb_number',
      'EWB',
    );
    const ewbNo = gst.generateEwbNumber(
      `${orgId}|${invoice.id}|${invoice.invoice_number}|${generatedAt.getTime()}`,
    );
    const validUntil = gst.computeEwayBillValidity(generatedAt, distanceKm);
    const actFromStateCode = gst.resolveStateCode(fromGstin) || org.state_code || '27';
    const actToStateCode =
      gst.resolveStateCode(toGstin) || gst.resolveStateCode(invoice.place_of_supply) || '27';
    const totInvoiceValue = round2(Number(invoice.grand_total || 0));

    const payload = {
      ewbNo,
      ewbDate: generatedAt.toISOString(),
      validUpto: validUntil.toISOString(),
      supplyType: 'O',
      docType: EWAY_DOC_TYPE_CODES[invoice.direction] || 'INV',
      docNo: invoice.invoice_number,
      docDate: this.gstDateLabel(invoice.invoice_date),
      from: {
        gstin: fromGstin || '',
        trdName: isSales ? org.name || invoice.counterparty_name : invoice.counterparty_name,
        addr1: isSales ? org.address || '' : '',
        addr2: '',
        place: fromLocation,
        stateCode: actFromStateCode,
        pin_code: isSales ? org.pin_code || '0' : '0',
      },
      to: {
        gstin: toGstin || '',
        trdName: isSales ? invoice.counterparty_name : org.name || invoice.counterparty_name,
        addr1: isSales ? '' : org.address || '',
        addr2: '',
        place: toLocation,
        stateCode: actToStateCode,
        pin_code: isSales ? '0' : org.pin_code || '0',
      },
      transMode: String(EWAY_TRANSPORT_MODE_CODES[transportMode]),
      transporter: {
        name: transporterName,
        gstin: transporterGstin || '',
        transDocNo: '',
        transDocDate: '',
      },
      vehicleNo: vehicleNumber || '',
      vehicleType: 'R',
      transactionType: 1,
      otherValue: 0,
      cessNonAdvolValue: 0,
      value: totInvoiceValue,
      cgstValue: round2(Number(invoice.cgst_total || 0)),
      sgstValue: round2(Number(invoice.sgst_total || 0)),
      igstValue: round2(Number(invoice.igst_total || 0)),
      cessValue: round2(Number(invoice.cess_total || 0) + 0),
      totInvoiceValue: round2(totInvoiceValue + Number(invoice.cess_total || 0)),
      actFromStateCode,
      actToStateCode,
      distance: distanceKm,
      validityDays: gst.ewayBillValidityDays(distanceKm),
    };

    const saved = await this.ewbRepo.save(
      this.ewbRepo.create({
        organization_id: orgId,
        ewb_number: ewbNumber,
        tax_invoice_id: invoice.id,
        status: 'generated',
        from_location: fromLocation,
        from_gstin: fromGstin,
        to_location: toLocation,
        to_gstin: toGstin,
        distance_km: distanceKm,
        transport_mode: transportMode,
        transporter_name: transporterName,
        transporter_gstin: transporterGstin,
        vehicle_number: vehicleNumber,
        document_number: invoice.invoice_number,
        document_date: invoice.invoice_date,
        generated_at: generatedAt,
        valid_until: validUntil,
        payload,
        notes: String(body.notes || '').trim().slice(0, 2000),
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: 'compliance.eway_bill_generate',
      resource_type: 'compliance_eway_bill',
      resource_id: saved.id,
      metadata: {
        ewb_number: saved.ewb_number,
        ewb_no: ewbNo,
        invoice_number: invoice.invoice_number,
        distance_km: distanceKm,
        valid_until: validUntil.toISOString(),
        transport_mode: transportMode,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'compliance.eway_bill.generated', {
      ewb_id: saved.id,
      ewb_number: saved.ewb_number,
      ewb_no: ewbNo,
      invoice_id: invoice.id,
      invoice_number: invoice.invoice_number,
      distance_km: distanceKm,
      valid_until: validUntil.toISOString(),
      grand_total: invoice.grand_total,
    });

    return saved;
  }

  async cancelEWayBill(actor: any, id: string): Promise<EwayBill> {
    const orgId = actor.organization_id;
    const ewb = await this.findEwayBill(orgId, id);
    if (ewb.status !== 'generated') {
      throw new ConflictException(
        `An e-Way bill in status ${ewb.status} cannot be cancelled`,
      );
    }
    ewb.status = 'cancelled';
    ewb.version += 1;
    const saved = await this.ewbRepo.save(ewb);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: 'compliance.eway_bill_cancel',
      resource_type: 'compliance_eway_bill',
      resource_id: saved.id,
      metadata: { ewb_number: saved.ewb_number, invoice_id: saved.tax_invoice_id },
    });

    await this.webhooks?.dispatchEvent(orgId, 'compliance.eway_bill_cancelled', {
      ewb_id: saved.id,
      ewb_number: saved.ewb_number,
      invoice_id: saved.tax_invoice_id,
    });

    return saved;
  }

  // ============================================================
  // GST returns
  // ============================================================

  async listGstReturns(
    orgId: string,
    filters: { return_type?: string; period?: string } = {},
  ) {
    const qb = this.returnRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId });
    if (
      filters.return_type &&
      GST_RETURN_TYPES.includes(filters.return_type as GstReturnType)
    ) {
      qb.andWhere('r.return_type = :returnType', {
        return_type: filters.return_type,
      });
    }
    if (filters.period && /^\d{4}-\d{2}$/.test(filters.period)) {
      qb.andWhere('r.period = :period', { period: filters.period });
    }
    return qb.orderBy('r.period', 'DESC').addOrderBy('r.created_at', 'DESC').take(100).getMany();
  }

  private buildGstr1Sections(
    invoices: TaxInvoice[],
    ownStateCode: string | null,
    advances: Gstr1AdvanceEntry[],
  ): Gstr1Sections {
    const b2bMap = new Map<string, Gstr1B2bEntry>();
    const b2csMap = new Map<string, Gstr1B2csEntry>();
    const nilMap = new Map<string, Gstr1NilEntry>();
    const hsnMap = new Map<string, Gstr1HsnEntry>();
    const cancelled = invoices.filter((inv) => inv.status === 'cancelled').length;

    for (const invoice of invoices) {
      const stateCode =
        gst.resolveStateCode(invoice.place_of_supply) ||
        gst.resolveStateCode(invoice.counterparty_gstin) ||
        ownStateCode ||
        '';
      const allNil =
        (invoice.lines || []).length > 0 &&
        (invoice.lines || []).every((line) => Number(line.taxable_value) > 0 && !Number(line.taxable_value) || false);

      if (invoice.counterparty_gstin) {
        const ctin = gst.normalizeGstin(invoice.counterparty_gstin);
        const entry: Gstr1B2bEntry = b2bMap.get(ctin) || { ctin, invs: [] };
        entry.invs.push({
          inum: invoice.invoice_number,
          idt: this.gstDateLabel(invoice.invoice_date),
          val: round2(Number(invoice.grand_total || 0)),
          pos: stateCode,
          rchrg: 'N',
          inv_typ: 'R',
          rt: Number(invoice.igst_total) > 0 ? this.dominantRate(invoice, 'igst') : this.dominantRate(invoice, 'cgst'),
          txval: round2(Number(invoice.taxable_total || 0)),
          camt: round2(Number(invoice.cgst_total || 0)),
          samt: round2(Number(invoice.sgst_total || 0)),
          iamt: round2(Number(invoice.igst_total || 0)),
        });
        b2bMap.set(ctin, entry);
      } else if (allNil) {
        const entry: Gstr1NilEntry =
          nilMap.get(stateCode) || { spc: stateCode, rn: 'N', rt: 'N', txval: 0 };
        entry.txval = round2(entry.txval + Number(invoice.taxable_total || 0));
        nilMap.set(stateCode, entry);
      } else {
        for (const line of invoice.lines || []) {
          const key = `${stateCode}|${lineTaxRate(line)}`;
          const entry: Gstr1B2csEntry =
            b2csMap.get(key) || { spc: stateCode, rt: lineTaxRate(line), typ: 'OE', txval: 0, camt: 0, samt: 0, iamt: 0 };
          entry.txval = round2(entry.txval + Number(line.taxable_value || 0));
          entry.camt = round2(entry.camt + Number(line.cgst_amount || 0));
          entry.samt = round2(entry.samt + Number(line.sgst_amount || 0));
          entry.iamt = round2(entry.iamt + Number(line.igst_amount || 0));
          b2csMap.set(key, entry);
        }
      }

      for (const line of invoice.lines || []) {
        const key = `${line.hsn_sac}|${lineTaxRate(line)}`;
        const entry: Gstr1HsnEntry =
          hsnMap.get(key) ||
          {
            num: hsnMap.size + 1,
            hsn_sc: line.hsn_sac,
            desc: line.description,
            uqc: line.unit,
            qty: 0,
            unit: line.unit,
            rt: lineTaxRate(line),
            txval: 0,
            camt: 0,
            samt: 0,
            iamt: 0,
          };
        entry.qty = round2(entry.qty + Number(line.quantity || 0));
        entry.txval = round2(entry.txval + Number(line.taxable_value || 0));
        entry.camt = round2(entry.camt + Number(line.cgst_amount || 0));
        entry.samt = round2(entry.samt + Number(line.sgst_amount || 0));
        entry.iamt = round2(entry.iamt + Number(line.igst_amount || 0));
        hsnMap.set(key, entry);
      }
    }

    const docNumbers = invoices
      .filter((inv) => inv.status !== 'cancelled')
      .map((inv) => inv.invoice_number)
      .sort();
    const docs: Gstr1DocEntry[] = [];
    if (docNumbers.length) {
      docs.push({
        doc_typ: 'INV',
        doc_start_no: docNumbers[0],
        doc_end_no: docNumbers[docNumbers.length - 1],
        total_doc: docNumbers.length,
        cancelled,
        net_issued: docNumbers.length,
      });
    }

    return {
      b2b: Array.from(b2bMap.values()),
      b2cs: Array.from(b2csMap.values()),
      at: advances,
      nil: Array.from(nilMap.values()),
      hsnsum: Array.from(hsnMap.values()),
      docs,
    };
  }

  private dominantRate(invoice: TaxInvoice, head: 'igst' | 'cgst'): number {
    let rate = 0;
    for (const line of invoice.lines || []) {
      const amount = Number(line[`${head}_amount`] || 0);
      if (amount > 0) {
        rate = lineTaxRate(line);
        break;
      }
    }
    return rate;
  }

  private async eligibleItcByHead(orgId: string, start: string, end: string) {
    const entries = await this.itcRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId })
      .andWhere('c.invoice_date >= :start', { start })
      .andWhere('c.invoice_date <= :end', { end })
      .getMany();
    const heads = { igst: 0, cgst: 0, sgst: 0, cess: 0 };
    const atRisk = { igst: 0, cgst: 0, sgst: 0, cess: 0 };
    for (const entry of entries) {
      const claimed = (amount: number) => {
        if (entry.match_status === 'matched') return amount;
        if (entry.match_status === 'partial') return round2(Math.abs(amount) / 2);
        return 0;
      };
      heads.igst += claimed(Number(entry.igst || 0));
      heads.cgst += claimed(Number(entry.cgst || 0));
      heads.sgst += claimed(Number(entry.sgst || 0));
      heads.cess += claimed(Number(entry.cess || 0));
      if (entry.match_status === 'missing_in_portal') {
        atRisk.igst += Number(entry.igst || 0);
        atRisk.cgst += Number(entry.cgst || 0);
        atRisk.sgst += Number(entry.sgst || 0);
        atRisk.cess += Number(entry.cess || 0);
      }
    }
    return {
      entries,
      eligible: {
        igst: round2(heads.igst),
        cgst: round2(heads.cgst),
        sgst: round2(heads.sgst),
        cess: round2(heads.cess),
      },
      at_risk: {
        igst: round2(atRisk.igst),
        cgst: round2(atRisk.cgst),
        sgst: round2(atRisk.sgst),
        cess: round2(atRisk.cess),
      },
    };
  }

  async generateGstReturn(
    actor: any,
    body: {
      return_type?: string;
      period?: string;
      advances?: Array<{ state_code?: string; gst_rate?: number; taxable_value?: number }>;
      notes?: string;
    } = {},
  ): Promise<GstReturn> {
    const orgId = actor.organization_id;
    requireFields(body, ['return_type', 'period']);
    const returnType = requireEnum(
      body.return_type,
      'return_type',
      GST_RETURN_TYPES,
    );
    const period = this.staticPeriod(body.period, new Date());
    const bounds = this.periodBounds(period);
    const org = await this.loadOwnOrganization(orgId);

    const invoices = await this.invoiceRepo
      .createQueryBuilder('i')
      .where('i.organization_id = :orgId', { orgId })
      .andWhere('i.invoice_date >= :start', { start: bounds.start })
      .andWhere('i.invoice_date <= :end', { end: bounds.end })
      .andWhere('i.status = :status', { status: 'issued' })
      .orderBy('i.invoice_date', 'ASC')
      .addOrderBy('i.invoice_number', 'ASC')
      .getMany();

    const outward = invoices.filter((inv) => inv.direction === 'sales');
    const sum = (rows: TaxInvoice[], key: 'taxable_total' | 'cgst_total' | 'sgst_total' | 'igst_total' | 'cess_total' | 'grand_total') =>
      round2(rows.reduce((total, row) => total + Number(row[key] || 0), 0));

    const advances: Gstr1AdvanceEntry[] = (Array.isArray(body.advances) ? body.advances : [])
      .slice(0, 200)
      .map((advance, index) => {
        const stateCode = gst.resolveStateCode(advance?.state_code);
        if (!stateCode) {
          throw new BadRequestException(
            `advances[${index}].state_code must be a 2 digit GST state code`,
          );
        }
        const rate = requireNumber(advance?.gst_rate, `advances[${index}].gst_rate`, {
          min: 0,
          max: 28,
          required: true,
        })!;
        if (!gst.isValidGstRate(rate)) {
          throw new BadRequestException(
            `advances[${index}].gst_rate must be one of: ${gst.GST_RATE_SLABS.join(', ')}`,
          );
        }
        const taxable = requireNumber(
          advance?.taxable_value,
          `advances[${index}].taxable_value`,
          { min: 0, max: 1_000_000_000, required: true },
        )!;
        const inter = gst.isInterState(org.state_code || stateCode, stateCode);
        const gross = round2((taxable * rate) / 100);
        return {
          spc: stateCode,
          rt: rate,
          ad_amount: round2(taxable),
          ad_camt: inter ? 0 : round2(gross / 2),
          ad_samt: inter ? 0 : round2(gross / 2),
          ad_iamt: inter ? gross : 0,
        };
      });

    const existing = await this.returnRepo.findOne({
      where: { organization_id: orgId, return_type: returnType, period },
    });
    if (existing && existing.status === 'filed') {
      throw new ConflictException(
        `${returnType.toUpperCase()} for ${period} is already filed and cannot be regenerated`,
      );
    }

    const itc = returnType === 'gstr3b'
      ? await this.eligibleItcByHead(orgId, bounds.start, bounds.end)
      : null;
    const eligibleItcTotal = itc
      ? round2(itc.eligible.igst + itc.eligible.cgst + itc.eligible.sgst + itc.eligible.cess)
      : 0;

    let sections: Record<string, any>;
    let taxableTurnover = 0;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;
    let cessTotal = 0;
    let netPayable = 0;

    if (returnType === 'gstr1') {
      sections = this.buildGstr1Sections(outward, org.state_code, advances) as Record<string, any>;
      taxableTurnover = sum(outward, 'taxable_total');
      cgstTotal = sum(outward, 'cgst_total');
      sgstTotal = sum(outward, 'sgst_total');
      igstTotal = sum(outward, 'igst_total');
      cessTotal = sum(outward, 'cess_total');
      netPayable = round2(cgstTotal + sgstTotal + igstTotal + cessTotal);
    } else {
      taxableTurnover = sum(outward, 'taxable_total');
      cgstTotal = sum(outward, 'cgst_total');
      sgstTotal = sum(outward, 'sgst_total');
      igstTotal = sum(outward, 'igst_total');
      cessTotal = sum(outward, 'cess_total');

      const dueDate = new Date(
        Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)), GSTR3B_DUE_DAY),
      );
      const payableCgst = round2(Math.max(0, cgstTotal - itc!.eligible.cgst));
      const payableSgst = round2(Math.max(0, sgstTotal - itc!.eligible.sgst));
      const payableIgst = round2(Math.max(0, igstTotal - itc!.eligible.igst));
      const payableCess = round2(Math.max(0, cessTotal - itc!.eligible.cess));
      netPayable = round2(payableCgst + payableSgst + payableIgst + payableCess);

      const daysLate = Math.max(
        0,
        Math.ceil((Date.now() - dueDate.getTime()) / 86400000),
      );
      const interestOn = (head: number) =>
        daysLate > 0 ? round2((head * (INTEREST_RATE_PA / 100) * daysLate) / 365) : 0;

      sections = {
        sec_3_1: {
          txval: taxableTurnover,
          igst: igstTotal,
          cgst: cgstTotal,
          sgst: sgstTotal,
          cess: cessTotal,
        },
        sec_4: {
          eligible_itc: itc!.eligible,
          itc_at_risk: itc!.at_risk,
        },
        sec_5_1: {
          due_date: dueDate.toISOString().slice(0, 10),
          interest_rate_pa: INTEREST_RATE_PA,
          days_late: daysLate,
          interest: {
            igst: interestOn(payableIgst),
            cgst: interestOn(payableCgst),
            sgst: interestOn(payableSgst),
            cess: interestOn(payableCess),
          },
        },
        sec_6_1: {
          payable_tax: {
            igst: payableIgst,
            cgst: payableCgst,
            sgst: payableSgst,
            cess: payableCess,
          },
          net_tax_payable: netPayable,
        },
        itc_entries_snapshot: itc!.entries.length,
      };
    }

    const returnData = {
      organization_id: orgId,
      return_type: returnType,
      period,
      gstin: org.gstin || '',
      status: 'generated' as const,
      gross_turnover: returnType === 'gstr1' ? sum(outward, 'grand_total') : sum(outward, 'grand_total'),
      taxable_turnover: taxableTurnover,
      cgst_total: cgstTotal,
      sgst_total: sgstTotal,
      igst_total: igstTotal,
      cess_total: cessTotal,
      itc_claimed: eligibleItcTotal,
      net_tax_payable: returnType === 'gstr3b' ? netPayable : 0,
      sections,
      notes: String(body.notes || '').trim().slice(0, 2000),
      created_by: actor?.id || null,
    };

    const saved = await this.returnRepo.save(
      this.returnRepo.create(
        existing
          ? { ...(existing as object), ...returnData, version: existing.version + 1 }
          : { ...returnData, arn: null, filed_at: null },
      ),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: 'compliance.gst_return_generate',
      resource_type: 'compliance_gst_return',
      resource_id: saved.id,
      metadata: {
        return_type: returnType,
        period,
        taxable_turnover: taxableTurnover,
        net_tax_payable: saved.net_tax_payable,
        invoices: outward.length,
      },
    });

    return saved;
  }

  async fileGstReturn(actor: any, id: string, body: { arn?: string } = {}) {
    const orgId = actor.organization_id;
    const gstReturn = await this.findReturn(orgId, id);
    if (!GST_RETURN_TRANSITIONS[gstReturn.status].includes('filed')) {
      throw new ConflictException(
        `A return in status ${gstReturn.status} cannot be filed`,
      );
    }
    const arn = requireString(body.arn ?? body.arn, 'arn', {
      min: 15,
      max: 80,
      required: true,
    })!;

    gstReturn.status = 'filed';
    gstReturn.arn = arn;
    gstReturn.filed_at = new Date();
    gstReturn.version += 1;
    const saved = await this.returnRepo.save(gstReturn);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: 'compliance.gst_return_filed',
      resource_type: 'compliance_gst_return',
      resource_id: saved.id,
      metadata: { return_type: saved.return_type, period: saved.period, arn },
    });

    await this.webhooks?.dispatchEvent(orgId, 'compliance.gst_return_filed', {
      return_id: saved.id,
      return_type: saved.return_type,
      period: saved.period,
      arn,
      filed_at: saved.filed_at,
      net_tax_payable: saved.net_tax_payable,
    });

    return saved;
  }

  // ============================================================
  // ITC reconciliation
  // ============================================================

  async listItcEntries(
    orgId: string,
    filters: { period?: string; match_status?: string } = {},
  ) {
    const qb = this.itcRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });
    if (filters.period && /^\d{4}-\d{2}$/.test(filters.period)) {
      qb.andWhere('c.period = :period', { period: filters.period });
    }
    if (
      filters.match_status &&
      ITC_MATCH_STATUSES.includes(filters.match_status as ItcMatchStatus)
    ) {
      qb.andWhere('c.match_status = :matchStatus', {
        match_status: filters.match_status,
      });
    }
    return qb
      .orderBy('c.invoice_date', 'DESC')
      .addOrderBy('c.created_at', 'DESC')
      .take(300)
      .getMany();
  }

  private async normalizeItcEntry(
    orgId: string,
    row: any,
    index: number,
  ): Promise<Partial<ItcReconciliation>> {
    const label = `entries[${index}]`;
    const supplierGstin = gst.normalizeGstin(row?.supplier_gstin);
    if (!gst.isValidGstin(supplierGstin)) {
      throw new BadRequestException(
        `${label}.supplier_gstin failed the GSTIN format and checksum validation`,
      );
    }
    const supplierName = requireString(row?.supplier_name, `${label}.supplier_name`, {
      min: 2,
      max: 300,
      required: true,
    })!;
    const portalInvoiceNumber = requireString(
      row?.portal_invoice_number,
      `${label}.portal_invoice_number`,
      { min: 2, max: 80, required: true },
    )!;
    const invoiceDate = optionalDate(row?.invoice_date, `${label}.invoice_date`);
    if (!invoiceDate) {
      throw new BadRequestException(`${label}.invoice_date is required`);
    }
    const taxableValue = Math.max(
      0,
      round2(requireNumber(row?.taxable_value ?? 0, `${label}.taxable_value`, { min: 0 })!),
    );
    const cgst = Math.max(
      0,
      round2(requireNumber(row?.cgst ?? 0, `${label}.cgst`, { min: 0 })!),
    );
    const sgst = Math.max(
      0,
      round2(requireNumber(row?.sgst ?? 0, `${label}.sgst`, { min: 0 })!),
    );
    const igst = Math.max(
      0,
      round2(requireNumber(row?.igst ?? 0, `${label}.igst`, { min: 0 })!),
    );
    const cess = Math.max(
      0,
      round2(requireNumber(row?.cess ?? 0, `${label}.cess`, { min: 0 })!),
    );
    const recordedItc =
      row?.recorded_itc === undefined || row?.recorded_itc === null || row?.recorded_itc === ''
        ? gst.itcTaxTotal({ cgst, sgst, igst, cess })
        : round2(requireNumber(row.recorded_itc, `${label}.recorded_itc`, { min: 0 })!);
    const portalItc =
      row?.portal_itc === undefined || row?.portal_itc === null || row?.portal_itc === ''
        ? gst.itcTaxTotal({ cgst, sgst, igst, cess })
        : round2(requireNumber(row.portal_itc, `${label}.portal_itc`, { min: 0 })!);

    let taxInvoiceId: string | null = null;
    if (row?.tax_invoice_id) {
      optionalUuid(row.tax_invoice_id, `${label}.tax_invoice_id`);
      const invoice = await this.invoiceRepo.findOne({
        where: { id: row.tax_invoice_id, organization_id: orgId },
      });
      taxInvoiceId = invoice ? invoice.id : null;
    }

    return {
      organization_id: orgId,
      tax_invoice_id: taxInvoiceId,
      supplier_gstin: supplierGstin,
      supplier_name: supplierName,
      portal_invoice_number: portalInvoiceNumber,
      invoice_date: invoiceDate.toISOString().slice(0, 10),
      taxable_value: taxableValue,
      cgst,
      sgst,
      igst,
      cess,
      recorded_itc: recordedItc,
      portal_itc: portalItc,
      variance: gst.itcVariance(recordedItc, portalItc),
      match_status: gst.itcMatchStatus(recordedItc, portalItc),
      period: this.staticPeriod(row?.period, invoiceDate),
      notes: String(row?.notes || '').trim().slice(0, 2000),
    };
  }

  async recordItcEntry(actor: any, body: any = {}) {
    const orgId = actor.organization_id;
    requireFields(body, ['supplier_gstin']);
    const entry = await this.normalizeItcEntry(orgId, body, 0);
    const saved = await this.itcRepo.save(
      this.itcRepo.create({ ...entry, created_by: actor?.id || null }),
    );
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: 'compliance.itc_record',
      resource_type: 'compliance_itc_entry',
      resource_id: saved.id,
      metadata: {
        supplier_gstin: saved.supplier_gstin,
        portal_invoice_number: saved.portal_invoice_number,
        recorded_itc: saved.recorded_itc,
        portal_itc: saved.portal_itc,
        variance: saved.variance,
        match_status: saved.match_status,
      },
    });
    return saved;
  }

  async bulkImportItc(actor: any, body: { entries?: any[] } = {}) {
    const orgId = actor.organization_id;
    if (!Array.isArray(body?.entries) || body.entries.length === 0) {
      throw new BadRequestException('entries must be a non-empty array');
    }
    if (body.entries.length > MAX_ITC_IMPORT_ROWS) {
      throw new BadRequestException(
        `A bulk import is limited to ${MAX_ITC_IMPORT_ROWS} rows`,
      );
    }
    const normalized: Array<Partial<ItcReconciliation>> = [];
    for (let index = 0; index < body.entries.length; index += 1) {
      normalized.push(await this.normalizeItcEntry(orgId, body.entries[index], index));
    }

    const entries = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(ItcReconciliation);
      const entities = normalized.map((entry) =>
        repo.create(entry as DeepPartial<ItcReconciliation>),
      );
      return repo.save(entities);
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: 'compliance.itc_bulk_import',
      resource_type: 'compliance_itc_entry',
      resource_id: orgId,
      metadata: { imported: entries.length },
    });

    return { imported: entries.length, entries };
  }

  async reconcileItc(actor: any, id: string): Promise<ItcReconciliation> {
    const orgId = actor.organization_id;
    const entry = await this.findItcEntry(orgId, id);
    if (entry.resolved_at) {
      throw new ConflictException(
        'This ITC entry has already been reconciled',
      );
    }
    entry.resolved_at = new Date();
    entry.version += 1;
    const saved = await this.itcRepo.save(entry);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: 'compliance.itc_reconcile',
      resource_type: 'compliance_itc_entry',
      resource_id: saved.id,
      metadata: {
        supplier_gstin: saved.supplier_gstin,
        match_status: saved.match_status,
        variance: saved.variance,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'compliance.itc_reconciled', {
      itc_id: saved.id,
      supplier_gstin: saved.supplier_gstin,
      portal_invoice_number: saved.portal_invoice_number,
      match_status: saved.match_status,
      recorded_itc: saved.recorded_itc,
      portal_itc: saved.portal_itc,
      variance: saved.variance,
    });

    return saved;
  }

  async autoReconcile(actor: any, body: { period?: string } = {}) {
    const orgId = actor.organization_id;
    const period = body?.period ? this.staticPeriod(body.period, new Date()) : null;

    const qb = this.itcRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });
    if (period) {
      qb.andWhere('c.period = :period', { period });
    }
    const entries = await qb.getMany();

    const invoices = await this.invoiceRepo.find({
      where: { organization_id: orgId, status: 'issued' },
      take: 2000,
    });
    const invoiceByKey = new Map<string, TaxInvoice>();
    for (const invoice of invoices) {
      const gstin = invoice.counterparty_gstin
        ? gst.normalizeGstin(invoice.counterparty_gstin)
        : '';
      invoiceByKey.set(`${gstin}|${invoice.invoice_number}`, invoice);
    }

    const summary = {
      matched: { count: 0, recorded_itc: 0, portal_itc: 0 },
      partial: { count: 0, variance: 0 },
      missing_in_books: { count: 0, value: 0 },
      missing_in_portal: { count: 0, value: 0 },
      value_variance: { count: 0, variance: 0 },
      unresolved: { count: 0 },
      linked_invoices: 0,
      variance_total: 0,
      net_eligible_itc: 0,
    };

    const updated: ItcReconciliation[] = [];
    for (const entry of entries) {
      const key = `${gst.normalizeGstin(entry.supplier_gstin)}|${entry.portal_invoice_number}`;
      const invoice = invoiceByKey.get(key);
      const variance = gst.itcVariance(entry.recorded_itc, entry.portal_itc);
      const matchStatus: ItcMatchStatus = entry.resolved_at
        ? entry.match_status
        : gst.itcMatchStatus(entry.recorded_itc, entry.portal_itc);

      entry.variance = variance;
      entry.match_status = matchStatus;
      if (invoice) {
        if (!entry.tax_invoice_id) entry.tax_invoice_id = invoice.id;
        summary.linked_invoices += 1;
      }
      // Matched entries are settled by the portal; anything else stays open.
      entry.resolved_at = matchStatus === 'matched' ? new Date() : null;
      entry.version += 1;
      updated.push(entry);

      const amount = round2(Number(entry.recorded_itc || 0));
      if (matchStatus === 'matched') {
        summary.matched.count += 1;
        summary.matched.recorded_itc = round2(summary.matched.recorded_itc + amount);
        summary.matched.portal_itc = round2(
          summary.matched.portal_itc + Number(entry.portal_itc || 0),
        );
        summary.net_eligible_itc = round2(summary.net_eligible_itc + amount);
      } else if (matchStatus === 'partial') {
        summary.partial.count += 1;
        summary.partial.variance = round2(summary.partial.variance + variance);
      } else if (matchStatus === 'missing_in_books') {
        summary.missing_in_books.count += 1;
        summary.missing_in_books.value = round2(
          summary.missing_in_books.value + Number(entry.portal_itc || 0),
        );
      } else if (matchStatus === 'missing_in_portal') {
        summary.missing_in_portal.count += 1;
        summary.missing_in_portal.value = round2(
          summary.missing_in_portal.value + amount,
        );
      } else if (matchStatus === 'value_variance') {
        summary.value_variance.count += 1;
        summary.value_variance.variance = round2(
          summary.value_variance.variance + variance,
        );
      } else {
        summary.unresolved.count += 1;
      }
      summary.variance_total = round2(summary.variance_total + variance);
    }

    if (updated.length) {
      await this.itcRepo.save(updated);
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id,
      action: 'compliance.itc_auto_reconcile',
      resource_type: 'compliance_itc_entry',
      resource_id: orgId,
      metadata: { period: period || 'all', scanned: updated.length, ...summary },
    });

    return {
      period: period || null,
      scanned: updated.length,
      ...summary,
      // ITC claimed but absent from the portal is the amount at risk.
      itc_at_risk: round2(summary.missing_in_portal.value),
      entries: updated,
    };
  }
}

/** GST rate implied by the tax actually charged on a line. */
function lineTaxRate(line: TaxInvoiceLine): number {
  const igst = Number(line?.igst_amount || 0);
  const cgst = Number(line?.cgst_amount || 0);
  const sgst = Number(line?.sgst_amount || 0);
  const taxable = Number(line?.taxable_value || 0);
  if (taxable <= 0) return 0;
  if (igst > 0) return round2((igst / taxable) * 100 * 100) / 100;
  if (cgst > 0 || sgst > 0) return round2(((cgst + sgst) / taxable) * 100);
  return 0;
}
