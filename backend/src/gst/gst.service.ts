import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { DataSource, Repository } from 'typeorm';
import QRCode from 'qrcode';
import { AuditService } from '../audit/audit.service';
import { Invoice } from '../payment/entities';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  requireDate,
  requireFields,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import {
  GST_EWAY_STATUSES,
  GST_REGISTRATION_TYPES,
  GST_STATE_CODES,
  GST_TDS_TCS_SECTIONS,
  GstEInvoice,
  GstEwayBill,
  GstTaxProfile,
  GstTdsTcsEntry,
  type GstTdsTcsSection,
  inspectGstin,
} from './entities/gst.entity';
import { HsnSacCode, HSN_SEED } from './entities/hsn-master.entity';

interface Actor {
  id: string;
  organization_id: string;
  role?: string;
}

/* ------------------------------------------------------------------ */
/* Tax engine (pure, deterministic)                                    */
/* ------------------------------------------------------------------ */

export interface GstLineInput {
  description?: string;
  hsn_code?: string;
  quantity: number;
  unit?: string;
  unit_price: number;
  discount_percent?: number;
  gst_rate: number;
  cess_rate?: number;
  is_service?: boolean;
}

export interface GstComputedLine {
  description: string;
  hsn_code: string;
  quantity: number;
  unit: string;
  unit_price: number;
  discount_amount: number;
  taxable_value: number;
  gst_rate: number;
  cess_rate: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  cess_amount: number;
  total_value: number;
  is_service: boolean;
}

export interface GstTaxBreakdown {
  inter_state: boolean;
  seller_state_code: string;
  buyer_state_code: string;
  lines: GstComputedLine[];
  subtotal: number;
  total_discount: number;
  taxable_value: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  cess_total: number;
  total_tax: number;
  round_off: number;
  invoice_total: number;
}

export const HALF_UP_ROUND = (value: number, places = 2): number => {
  const factor = 10 ** places;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
};

/**
 * Compute a GST breakdown for document lines. Intra-state supply splits the
 * rate evenly into CGST/SGST; inter-state supply applies a single IGST.
 * Cess is computed on the line taxable value.
 */
export function computeGst(
  lines: GstLineInput[],
  options: { seller_state_code: string; buyer_state_code: string },
): GstTaxBreakdown {
  const sellerState = String(options.seller_state_code || '').padStart(2, '0');
  const buyerState = String(options.buyer_state_code || '').padStart(2, '0');
  const interState = sellerState !== buyerState;
  const safeLines = Array.isArray(lines) ? lines : [];

  if (safeLines.some((line) => Number(line.quantity) <= 0)) {
    throw new BadRequestException('Each line must declare a positive quantity');
  }
  if (safeLines.some((line) => Number(line.unit_price) < 0)) {
    throw new BadRequestException('Unit price cannot be negative');
  }

  const computed: GstComputedLine[] = safeLines.map((line, index) => {
    const quantity = Number(line.quantity);
    const unitPrice = Number(line.unit_price);
    const gross = HALF_UP_ROUND(quantity * unitPrice);
    const discountPercent = Math.min(
      100,
      Math.max(0, Number(line.discount_percent ?? 0)),
    );
    const discount = HALF_UP_ROUND((gross * discountPercent) / 100);
    const taxable = HALF_UP_ROUND(gross - discount);
    const gstRate = Math.min(100, Math.max(0, Number(line.gst_rate ?? 0)));
    const cessRate = Math.min(100, Math.max(0, Number(line.cess_rate ?? 0)));
    const half = HALF_UP_ROUND((taxable * gstRate) / 200);
    const igst = HALF_UP_ROUND((taxable * gstRate) / 100);
    const cess = HALF_UP_ROUND((taxable * cessRate) / 100);
    return {
      description: String(line.description ?? `Line ${index + 1}`),
      hsn_code: String(line.hsn_code ?? ''),
      quantity,
      unit: String(line.unit ?? 'pcs'),
      unit_price: unitPrice,
      discount_amount: discount,
      taxable_value: taxable,
      gst_rate: gstRate,
      cess_rate: cessRate,
      cgst_amount: interState ? 0 : half,
      sgst_amount: interState ? 0 : half,
      igst_amount: interState ? igst : 0,
      cess_amount: cess,
      total_value: HALF_UP_ROUND(
        taxable + (interState ? igst : half * 2) + cess,
      ),
      is_service: Boolean(line.is_service),
    };
  });

  const sum = (pick: (line: GstComputedLine) => number) =>
    HALF_UP_ROUND(computed.reduce((acc, line) => acc + pick(line), 0));

  const subtotal = sum((l) => l.quantity * l.unit_price);
  const totalDiscount = sum((l) => l.discount_amount);
  const taxableValue = sum((l) => l.taxable_value);
  const cgstTotal = sum((l) => l.cgst_amount);
  const sgstTotal = sum((l) => l.sgst_amount);
  const igstTotal = sum((l) => l.igst_amount);
  const cessTotal = sum((l) => l.cess_amount);
  const totalTax = HALF_UP_ROUND(
    cgstTotal + sgstTotal + igstTotal + cessTotal,
  );
  const grossTotal = HALF_UP_ROUND(taxableValue + totalTax);
  // Invoices are rounded to the nearest rupee at the document level.
  const invoiceTotal = Math.round(grossTotal);
  return {
    inter_state: interState,
    seller_state_code: sellerState,
    buyer_state_code: buyerState,
    lines: computed,
    subtotal,
    total_discount: totalDiscount,
    taxable_value: taxableValue,
    cgst_total: cgstTotal,
    sgst_total: sgstTotal,
    igst_total: igstTotal,
    cess_total: cessTotal,
    total_tax: totalTax,
    round_off: HALF_UP_ROUND(invoiceTotal - grossTotal),
    invoice_total: invoiceTotal,
  };
}

/** e-Way Bill validity window derived from declared distance. */
export function ewayValidityDays(distanceKm: number): number {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0) {
    throw new BadRequestException('distance_km must be a positive number');
  }
  if (distanceKm <= 100) return 1;
  return Math.ceil(distanceKm / 100);
}

export function ewayValidUpto(from: Date, distanceKm: number): string {
  const days = ewayValidityDays(distanceKm);
  const end = new Date(from);
  end.setDate(end.getDate() + days - 1);
  end.setHours(23, 59, 59, 0);
  return end.toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ */
/* NIC e-invoice payload (schema v1.03 shape)                          */
/* ------------------------------------------------------------------ */

export interface EinvoicePayloadParams {
  irn: string;
  invoice: {
    invoice_number: string;
    invoice_date: string;
    total_amount: number;
    tax_amount: number;
    shipping_amount?: number;
    discount_amount?: number;
    line_items?: any[];
  };
  seller: GstTaxProfile;
  buyer: {
    gstin: string;
    legal_name: string;
    address?: string;
    pincode?: string;
    state_code?: string;
  };
  breakdown: GstTaxBreakdown;
}

export function buildEinvoicePayload(params: EinvoicePayloadParams): Record<string, unknown> {
  const { irn, invoice, seller, buyer, breakdown } = params;
  const itemList = breakdown.lines.map((line, index) => ({
    SlNo: index + 1,
    PrdDesc: line.description.slice(0, 300),
    IsServc: line.is_service ? 'Y' : 'N',
    HsnCd: line.hsn_code || '',
    Qty: Number(line.quantity),
    Unit: line.unit,
    UnitPrice: Number(line.unit_price),
    TotAmt: Number((line.quantity * line.unit_price).toFixed(2)),
    Discount: Number(line.discount_amount.toFixed(2)),
    AssessAmt: Number(line.taxable_value.toFixed(2)),
    GstRt: Number(line.gst_rate.toFixed(2)),
    IgstAmt: breakdown.inter_state ? Number(line.igst_amount.toFixed(2)) : 0,
    CgstAmt: Number(line.cgst_amount.toFixed(2)),
    SgstAmt: Number(line.sgst_amount.toFixed(2)),
    CesRt: Number(line.cess_rate.toFixed(2)),
    CesAmt: Number(line.cess_amount.toFixed(2)),
    TotItemVal: Number(line.total_value.toFixed(2)),
  }));

  return {
    Version: '1.03',
    TranDtls: {
      TaxSch: 'GST',
      SupTyp: breakdown.inter_state ? 'INTER' : 'INTRA',
      RegRev: 'R',
      EcmGstin: null,
      IgstOnIntra: 'N',
    },
    DocDtls: {
      Typ: invoice.invoice_number.toLowerCase().includes('credit')
        ? 'CRN'
        : 'INV',
      No: invoice.invoice_number,
      Dt: String(invoice.invoice_date).slice(0, 10),
    },
    SellerDtls: {
      Gstin: seller.gstin,
      LglNm: seller.legal_name || seller.trade_name || '',
      TrdNm: seller.trade_name || seller.legal_name || '',
      Addr1: seller.address || '',
      Loc: '',
      Pin: Number(seller.pincode || 0) || undefined,
      Stcd: seller.state_code,
      Ph: seller.contact_phone.replace(/[^0-9+]/g, '').slice(0, 12) || undefined,
      Em: seller.contact_email || undefined,
    },
    BuyerDtls: {
      Gstin: buyer.gstin,
      LglNm: buyer.legal_name,
      TrdNm: buyer.legal_name,
      Addr1: buyer.address || '',
      Loc: '',
      Pin: Number(buyer.pincode || 0) || undefined,
      Stcd: buyer.state_code || '',
      Pos: buyer.state_code || '',
      Ph: undefined,
      Em: undefined,
    },
    DispDtls: {
      Nm: buyer.legal_name,
      Addr1: buyer.address || '',
      Loc: '',
      Pin: Number(buyer.pincode || 0) || undefined,
      Stcd: buyer.state_code || '',
    },
    ShipDtls: {
      Gstin: buyer.gstin,
      LglNm: buyer.legal_name,
      Addr1: buyer.address || '',
      Loc: '',
      Pin: Number(buyer.pincode || 0) || undefined,
      Stcd: buyer.state_code || '',
    },
    ItemList: itemList,
    ValDtls: {
      AssVal: Number(breakdown.taxable_value.toFixed(2)),
      CgstVal: Number(breakdown.cgst_total.toFixed(2)),
      SgstVal: Number(breakdown.sgst_total.toFixed(2)),
      IgstVal: Number(breakdown.igst_total.toFixed(2)),
      CesVal: Number(breakdown.cess_total.toFixed(2)),
      Discount: Number(breakdown.total_discount.toFixed(2)),
      OthChrg: Number(invoice.shipping_amount ?? 0),
      RndOffAmt: Number(breakdown.round_off),
      TotInvVal: Number(breakdown.invoice_total.toFixed(2)),
      // Stored so the IRP handshake and the register agree on the value.
      TotInvValFc: Number(breakdown.invoice_total.toFixed(2)),
    },
    // Provenance for receivers that dedupe by delivery, not by IRN.
    IrnHint: irn,
  };
}

/* ------------------------------------------------------------------ */
/* Service                                                             */
/* ------------------------------------------------------------------ */

@Injectable()
export class GstService implements OnModuleInit {
  private readonly logger = new Logger(GstService.name);

  constructor(
    @InjectRepository(GstTaxProfile)
    private readonly profileRepo: Repository<GstTaxProfile>,
    @InjectRepository(GstEInvoice)
    private readonly eInvoiceRepo: Repository<GstEInvoice>,
    @InjectRepository(GstEwayBill)
    private readonly ewayRepo: Repository<GstEwayBill>,
    @InjectRepository(GstTdsTcsEntry)
    private readonly tdsTcsRepo: Repository<GstTdsTcsEntry>,
    @InjectRepository(HsnSacCode)
    private readonly hsnRepo: Repository<HsnSacCode>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.seedHsnMasterIfEmpty();
    } catch (error) {
      this.logger.warn(`HSN seed skipped: ${(error as Error).message}`);
    }
  }

  private async seedHsnMasterIfEmpty(): Promise<void> {
    const count = await this.hsnRepo.count();
    if (count > 0) return;
    await this.hsnRepo.save(
      HSN_SEED.map((seed) => ({
        code: seed.code,
        type: seed.type,
        description: seed.description,
        default_gst_rate: seed.default_gst_rate,
        default_cess_rate: seed.default_cess_rate ?? 0,
        is_active: true,
      })),
    );
    this.logger.log(`Seeded ${HSN_SEED.length} HSN/SAC classification codes`);
  }

  /* ---------------- profiles ---------------- */

  async getProfile(orgId: string): Promise<GstTaxProfile | null> {
    return this.profileRepo.findOne({ where: { organization_id: orgId } });
  }

  async requireProfile(orgId: string): Promise<GstTaxProfile> {
    const profile = await this.getProfile(orgId);
    if (!profile) {
      throw new BadRequestException(
        'GST tax profile is not configured for this organization',
      );
    }
    return profile;
  }

  async upsertProfile(
    actor: Actor,
    body: Record<string, any>,
  ): Promise<GstTaxProfile> {
    const orgId = actor.organization_id;
    const gstin = requireString(body.gstin, 'gstin').toUpperCase();
    const inspection = inspectGstin(gstin);
    if (!inspection.valid) {
      throw new BadRequestException(
        inspection.message || 'GSTIN failed validation',
      );
    }
    const stateCode =
      String(body.state_code || inspection.state_code || '').padStart(2, '0') ||
      inspection.state_code;
    if (!GST_STATE_CODES[stateCode]) {
      throw new BadRequestException(`Unknown state code ${stateCode}`);
    }
    const registrationType = String(
      body.registration_type || 'regular',
    ) as GstTaxProfile['registration_type'];
    if (!GST_REGISTRATION_TYPES.includes(registrationType)) {
      throw new BadRequestException('Invalid registration_type');
    }

    const existing = await this.getProfile(orgId);
    if (existing && existing.gstin !== gstin) {
      // Changing the registration number invalidates issued e-invoices.
      throw new ConflictException(
        'GSTIN cannot be changed once configured; contact an administrator',
      );
    }

    const threshold = Number(body.e_way_threshold ?? 50000);
    const payload = {
      gstin,
      legal_name: String(body.legal_name ?? existing?.legal_name ?? '').slice(0, 200),
      trade_name: String(body.trade_name ?? existing?.trade_name ?? '').slice(0, 200),
      state_code: stateCode,
      registration_type: registrationType,
      address: String(body.address ?? existing?.address ?? '').slice(0, 5000),
      pincode: String(body.pincode ?? existing?.pincode ?? '')
        .replace(/[^0-9]/g, '')
        .slice(0, 10),
      e_invoice_enabled: body.e_invoice_enabled ?? existing?.e_invoice_enabled ?? false,
      e_way_enabled: body.e_way_enabled ?? existing?.e_way_enabled ?? true,
      e_way_threshold:
        Number.isFinite(threshold) && threshold > 0 ? threshold : 50000,
      contact_phone: String(body.contact_phone ?? existing?.contact_phone ?? '').slice(0, 100),
      contact_email: String(body.contact_email ?? existing?.contact_email ?? '').slice(0, 150),
      verified_at: new Date(),
    };

    const saved = existing
      ? await this.profileRepo.save({ ...existing, ...payload })
      : await this.profileRepo.save({
          ...payload,
          organization_id: orgId,
        } as any);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: existing ? 'gst.profile_update' : 'gst.profile_create',
      resource_type: 'gst_tax_profile',
      resource_id: saved.id,
      metadata: { gstin: saved.gstin, state_code: saved.state_code },
    });
    return saved;
  }

  validateGstin(rawGstin: unknown) {
    return inspectGstin(rawGstin);
  }

  /* ---------------- HSN master ---------------- */

  async listHsn(query: { q?: string; type?: string } = {}) {
    const rows = await this.hsnRepo.find({ order: { code: 'ASC' } });
    const q = (query.q || '').trim().toLowerCase();
    return rows.filter((row) => {
      if (query.type && row.type !== query.type) return false;
      if (!q) return true;
      return (
        row.code.includes(q) ||
        row.description.toLowerCase().includes(q)
      );
    });
  }

  async createHsn(actor: Actor, body: Record<string, any>): Promise<HsnSacCode> {
    requireFields(body, ['code', 'description'], 'HSN payload');
    const code = String(body.code).replace(/[^0-9]/g, '');
    if (code.length < 4 || code.length > 12) {
      throw new BadRequestException('HSN/SAC code must be 4-12 digits');
    }
    const type = String(body.type || 'hsn') === 'sac' ? 'sac' : 'hsn';
    const duplicate = await this.hsnRepo.findOne({ where: { code } });
    if (duplicate) {
      throw new ConflictException(`HSN/SAC code ${code} already exists`);
    }
    const rate = Number(body.default_gst_rate ?? 18);
    if (rate < 0 || rate > 28) {
      throw new BadRequestException('GST rate must be between 0 and 28');
    }
    const cessRate = Math.max(0, Math.min(60, Number(body.default_cess_rate ?? 0)));
    const saved = await this.hsnRepo.save({
      code,
      type,
      description: String(body.description).slice(0, 300),
      default_gst_rate: rate,
      default_cess_rate: cessRate,
      is_active: body.is_active ?? true,
      organization_id: undefined,
    } as any);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'gst.hsn_create',
      resource_type: 'gst_hsn_master',
      resource_id: saved.id,
      metadata: { code, default_gst_rate: rate },
    });
    return saved;
  }

  /** Resolve the GST rate for an HSN code, preferring an active master row. */
  async resolveRate(orgId: string, hsnCode: string) {
    const code = hsnCode.replace(/[^0-9]/g, '');
    const row = await this.hsnRepo.findOne({ where: { code } });
    return {
      hsn_code: code,
      gst_rate: Number(row?.default_gst_rate ?? 18),
      cess_rate: Number(row?.default_cess_rate ?? 0),
      description: row?.description ?? '',
      is_service: row?.type === 'sac',
    };
  }

  /* ---------------- tax calculation ---------------- */

  calculateTax(
    orgProfile: GstTaxProfile | null,
    body: Record<string, any>,
  ): GstTaxBreakdown {
    requireFields(body, ['lines'], 'tax calculation');
    if (!Array.isArray(body.lines) || body.lines.length === 0) {
      throw new BadRequestException('lines must contain at least one line');
    }
    const sellerState =
      String(body.seller_state_code ?? orgProfile?.state_code ?? '27').padStart(
        2,
        '0',
      );
    const buyerState = String(body.buyer_state_code ?? '').padStart(2, '0');
    if (!buyerState) {
      throw new BadRequestException(
        'buyer_state_code is required to determine IGST vs CGST/SGST',
      );
    }
    const lines: GstLineInput[] = body.lines.map((line: any) => ({
      description: String(line.description ?? ''),
      hsn_code: String(line.hsn_code ?? ''),
      quantity: Number(line.quantity),
      unit: String(line.unit ?? 'pcs'),
      unit_price: Number(line.unit_price),
      discount_percent: Number(line.discount_percent ?? 0),
      gst_rate: Number(line.gst_rate ?? 18),
      cess_rate: Number(line.cess_rate ?? 0),
      is_service: Boolean(line.is_service),
    }));
    return computeGst(lines, { seller_state_code: sellerState, buyer_state_code: buyerState });
  }

  /* ---------------- e-invoices ---------------- */

  async listEInvoices(
    orgId: string,
    query: { status?: string; invoice_id?: string } = {},
  ) {
    const rows = await this.eInvoiceRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
    return rows.filter((row) => {
      if (query.status && row.status !== query.status) return false;
      if (query.invoice_id && row.invoice_id !== query.invoice_id) return false;
      return true;
    });
  }

  async generateEinvoice(
    actor: Actor,
    body: Record<string, any>,
  ): Promise<GstEInvoice> {
    requireFields(body, ['invoice_id', 'buyer_gstin'], 'e-invoice request');
    requireUuid(body.invoice_id, 'invoice_id');
    const orgId = actor.organization_id;
    const buyerGstin = String(body.buyer_gstin).toUpperCase();
    const buyerCheck = inspectGstin(buyerGstin);
    if (!buyerCheck.valid) {
      throw new BadRequestException(
        buyerCheck.message || 'Buyer GSTIN failed validation',
      );
    }

    const invoice = await this.invoiceRepo.findOne({
      where: { id: body.invoice_id, organization_id: orgId },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');

    const profile = await this.requireProfile(orgId);
    if (!profile.e_invoice_enabled) {
      throw new BadRequestException(
        'e-Invoicing is disabled on this organization tax profile',
      );
    }
    const existing = await this.eInvoiceRepo.findOne({
      where: { organization_id: orgId, invoice_id: invoice.id },
    });
    if (existing && existing.status === 'generated') {
      throw new ConflictException('An IRN already exists for this invoice');
    }

    const lineItems: any[] = Array.isArray(invoice.line_items)
      ? invoice.line_items
      : this.linesFromInvoiceTotals(invoice);
    const lines: GstLineInput[] = lineItems.map((line: any) => ({
      description: String(line.description ?? line.item_name ?? line.name ?? 'Item'),
      hsn_code: String(line.hsn_code ?? line.hsn ?? ''),
      quantity: Number(line.quantity ?? 1),
      unit: String(line.unit ?? 'pcs'),
      unit_price: Number(line.unit_price ?? line.price ?? 0),
      discount_percent: Number(line.discount_percent ?? 0),
      gst_rate: Number(line.gst_rate ?? 18),
      cess_rate: Number(line.cess_rate ?? 0),
      is_service: Boolean(line.is_service),
    }));
    if (!lines.length) {
      throw new BadRequestException(
        'Invoice has no line items; add structured lines before generating an IRN',
      );
    }

    // Buyer state from GSTIN when the caller does not override it.
    const buyerState = String(body.buyer_state_code ?? buyerCheck.state_code).padStart(2, '0');
    const breakdown = computeGst(lines, {
      seller_state_code: profile.state_code,
      buyer_state_code: buyerState,
    });

    const irn = createHash('sha256')
      .update(
        JSON.stringify({
          seller_gstin: profile.gstin,
          invoice_number: invoice.invoice_number,
          invoice_date: invoice.invoice_date,
          taxable: breakdown.taxable_value,
          total: breakdown.invoice_total,
          buyer_gstin: buyerGstin,
          nonce: randomBytes(8).toString('hex'),
        }),
      )
      .digest('hex');

    const payload = buildEinvoicePayload({
      irn,
      invoice: {
        invoice_number: invoice.invoice_number,
        invoice_date: invoice.invoice_date,
        total_amount: Number(invoice.total_amount),
        tax_amount: Number(invoice.tax_amount),
        shipping_amount: Number(invoice.shipping_amount ?? 0),
        discount_amount: Number(invoice.discount_amount ?? 0),
        line_items: lineItems,
      },
      seller: profile,
      buyer: {
        gstin: buyerGstin,
        legal_name: String(body.buyer_name ?? invoice.supplier_name ?? ''),
        address: String(body.buyer_address ?? ''),
        pincode: String(body.buyer_pincode ?? ''),
        state_code: buyerState,
      },
      breakdown,
    });

    const qrPayload = JSON.stringify({
      Irn: irn,
      SellerGstin: profile.gstin,
      BuyerGstin: buyerGstin,
      DocNo: invoice.invoice_number,
      DocDt: String(invoice.invoice_date).slice(0, 10),
      DocVal: Number(breakdown.invoice_total.toFixed(2)),
    });
    const signedQr = await QRCode.toDataURL(qrPayload, { margin: 1, width: 320 });

    const record = existing
      ? await this.eInvoiceRepo.save({
          ...existing,
          status: 'generated',
          irn,
          ack_no: this.buildAckNo(),
          ack_date: new Date(),
          total_taxable_value: breakdown.taxable_value,
          total_invoice_value: breakdown.invoice_total,
          signed_qr: signedQr,
          payload_json: JSON.stringify(payload),
          cancel_reason: '',
          cancelled_at: null,
        })
      : await this.eInvoiceRepo.save({
          organization_id: orgId,
          invoice_id: invoice.id,
          invoice_number: invoice.invoice_number,
          invoice_date: invoice.invoice_date,
          irn,
          status: 'generated',
          ack_no: this.buildAckNo(),
          ack_date: new Date(),
          total_taxable_value: breakdown.taxable_value,
          total_invoice_value: breakdown.invoice_total,
          signed_qr: signedQr,
          payload_json: JSON.stringify(payload),
          created_by: actor.id,
        } as any);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'gst.einvoice_generate',
      resource_type: 'gst_einvoices',
      resource_id: record.id,
      metadata: {
        irn,
        invoice_number: invoice.invoice_number,
        total_invoice_value: breakdown.invoice_total,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'gst.einvoice_generated', {
      e_invoice_id: record.id,
      invoice_id: invoice.id,
      invoice_number: invoice.invoice_number,
      irn,
      total_invoice_value: breakdown.invoice_total,
      taxable_value: breakdown.taxable_value,
    });
    return record;
  }

  async cancelEinvoice(
    actor: Actor,
    id: string,
    body: Record<string, any>,
  ): Promise<GstEInvoice> {
    requireUuid(id, 'e-invoice id');
    requireFields(body, ['reason'], 'cancellation');
    const record = await this.eInvoiceRepo.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!record) throw new NotFoundException('e-Invoice not found');
    if (record.status === 'cancelled') {
      throw new ConflictException('e-Invoice is already cancelled');
    }
    const withinWindow = this.cancellationWindowOk(record.ack_date);
    if (!withinWindow) {
      throw new BadRequestException(
        'IRN can only be cancelled within 24 hours of acknowledgement',
      );
    }
    record.status = 'cancelled';
    record.cancel_reason = String(body.reason).slice(0, 500);
    record.cancelled_at = new Date();
    const saved = await this.eInvoiceRepo.save(record);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'gst.einvoice_cancel',
      resource_type: 'gst_einvoices',
      resource_id: saved.id,
      metadata: { irn: saved.irn, reason: saved.cancel_reason },
    });
    await this.webhooks?.dispatchEvent(
      actor.organization_id,
      'gst.einvoice_cancelled',
      {
        e_invoice_id: saved.id,
        invoice_number: saved.invoice_number,
        irn: saved.irn,
        reason: saved.cancel_reason,
      },
    );
    return saved;
  }

  private cancellationWindowOk(ackDate: Date | null): boolean {
    if (!ackDate) return true;
    const hours = (Date.now() - new Date(ackDate).getTime()) / 3_600_000;
    return hours <= 24;
  }

  private buildAckNo(): string {
    const now = new Date();
    const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
    const seq = Math.floor(100000 + Math.random() * 899999);
    return `${ymd}${seq}`;
  }

  private linesFromInvoiceTotals(invoice: Invoice): any[] {
    // Legacy invoices without structured lines still produce a defensible
    // single-line document so the register never drops them.
    return [
      {
        description: 'Goods / services as invoiced',
        quantity: 1,
        unit: 'lot',
        unit_price: Number(invoice.subtotal ?? 0),
        gst_rate:
          Number(invoice.subtotal) > 0
            ? Number(((invoice.tax_amount / invoice.subtotal) * 100).toFixed(2))
            : 0,
      },
    ];
  }

  /* ---------------- e-way bills ---------------- */

  async listEwayBills(orgId: string, query: { status?: string } = {}) {
    const rows = await this.ewayRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
    return query.status
      ? rows.filter((row) => row.status === query.status)
      : rows;
  }

  async createEwayBill(
    actor: Actor,
    body: Record<string, any>,
  ): Promise<GstEwayBill> {
    requireFields(
      body,
      ['invoice_id', 'from_pincode', 'to_pincode', 'distance_km', 'vehicle_number'],
      'e-way bill request',
    );
    const orgId = actor.organization_id;
    const invoice = await this.invoiceRepo.findOne({
      where: { id: body.invoice_id, organization_id: orgId },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');

    const profile = await this.requireProfile(orgId);
    const totalValue = Number(invoice.total_amount);
    if (profile.e_way_enabled && totalValue > Number(profile.e_way_threshold)) {
      // Above the statutory threshold an e-way bill is mandatory; generation
      // proceeds through this endpoint regardless of enforcement mode.
      this.logger.debug(
        `e-way required for invoice ${invoice.invoice_number} (${totalValue} > ${profile.e_way_threshold})`,
      );
    }

    const existing = await this.ewayRepo.findOne({
      where: { organization_id: orgId, invoice_id: invoice.id },
    });
    if (existing && existing.status === 'active') {
      throw new ConflictException(
        'An active e-way bill already exists for this invoice',
      );
    }

    const distanceKm = Number(body.distance_km);
    const validUpto = ewayValidUpto(new Date(), distanceKm);
    const ewbNumber = this.buildEwbNumber();

    const linkedIrn = await this.eInvoiceRepo.findOne({
      where: { organization_id: orgId, invoice_id: invoice.id },
    });

    const saved = await this.ewayRepo.save({
      organization_id: orgId,
      invoice_id: invoice.id,
      e_invoice_id: linkedIrn?.id ?? null,
      invoice_number: invoice.invoice_number,
      ewb_number: ewbNumber,
      status: 'active',
      supply_type: String(body.supply_type ?? 'outward').slice(0, 15),
      transport_mode: String(body.transport_mode ?? 'road').slice(0, 15),
      document_number: String(body.document_number ?? invoice.invoice_number).slice(0, 20),
      document_date: String(body.document_date ?? invoice.invoice_date).slice(0, 10),
      vehicle_number: String(body.vehicle_number).toUpperCase().slice(0, 20),
      transporter_name: String(body.transporter_name ?? '').slice(0, 200),
      transporter_gstin: String(body.transporter_gstin ?? '')
        .toUpperCase()
        .slice(0, 15),
      from_pincode: String(body.from_pincode).replace(/[^0-9]/g, '').slice(0, 15),
      to_pincode: String(body.to_pincode).replace(/[^0-9]/g, '').slice(0, 15),
      distance_km: distanceKm,
      valid_upto: validUpto,
      total_invoice_value: totalValue,
      created_by: actor.id,
    } as any);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'gst.eway_generate',
      resource_type: 'gst_eway_bills',
      resource_id: saved.id,
      metadata: {
        ewb_number: ewbNumber,
        invoice_number: invoice.invoice_number,
        distance_km: distanceKm,
        valid_upto: validUpto,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'gst.eway_generated', {
      e_way_bill_id: saved.id,
      invoice_id: invoice.id,
      ewb_number: ewbNumber,
      valid_upto: validUpto,
    });
    return saved;
  }

  async cancelEwayBill(
    actor: Actor,
    id: string,
    body: Record<string, any>,
  ): Promise<GstEwayBill> {
    requireUuid(id, 'e-way bill id');
    requireFields(body, ['reason'], 'cancellation');
    const bill = await this.ewayRepo.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!bill) throw new NotFoundException('e-Way bill not found');
    if (bill.status === 'cancelled') {
      throw new ConflictException('e-Way bill is already cancelled');
    }
    bill.status = 'cancelled';
    bill.cancel_reason_extend_note = String(body.reason).slice(0, 600);
    const saved = await this.ewayRepo.save(bill);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'gst.eway_cancel',
      resource_type: 'gst_eway_bills',
      resource_id: saved.id,
      metadata: { ewb_number: saved.ewb_number, reason: saved.cancel_reason_extend_note },
    });
    return saved;
  }

  async extendEwayBill(
    actor: Actor,
    id: string,
    body: Record<string, any>,
  ): Promise<GstEwayBill> {
    requireUuid(id, 'e-way bill id');
    const additionalDays = Number(body.additional_days ?? 0);
    if (!Number.isInteger(additionalDays) || additionalDays < 1 || additionalDays > 3) {
      throw new BadRequestException(
        'additional_days must be an integer between 1 and 3 (GST rules)',
      );
    }
    const bill = await this.ewayRepo.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!bill) throw new NotFoundException('e-Way bill not found');
    if (bill.status !== 'active') {
      throw new ConflictException(
        `Only active e-way bills can be extended (current status ${bill.status})`,
      );
    }
    const current = new Date(bill.valid_upto);
    current.setDate(current.getDate() + additionalDays);
    bill.valid_upto = current.toISOString().slice(0, 10);
    bill.extension_days = Number(bill.extension_days ?? 0) + additionalDays;
    bill.status = 'extended';
    const saved = await this.ewayRepo.save(bill);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'gst.eway_extend',
      resource_type: 'gst_eway_bills',
      resource_id: saved.id,
      metadata: { ewb_number: saved.ewb_number, additional_days: additionalDays },
    });
    return saved;
  }

  private buildEwbNumber(): string {
    const now = new Date();
    const stamp = now
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, '')
      .slice(2);
    const seq = Math.floor(10000000 + Math.random() * 89999999);
    return `${stamp}${String(seq).slice(0, 4)}`;
  }

  /* ---------------- returns register (GSTR-1 style) ---------------- */

  async returnRegister(orgId: string, period: string) {
    if (!/^\d{4}-\d{2}$/.test(String(period))) {
      throw new BadRequestException('period must be formatted as YYYY-MM');
    }
    const [year, month] = period.split('-').map(Number);
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 1));
    if (end <= start) throw new BadRequestException('Invalid period');

    const invoices = await this.invoiceRepo.find({
      where: { organization_id: orgId },
      order: { invoice_date: 'ASC' },
    });
    const inPeriod = invoices.filter((invoice) => {
      const date = new Date(`${String(invoice.invoice_date).slice(0, 10)}T00:00:00Z`);
      return date >= start && date < end;
    });

    const draftOrCancelled = new Set(['draft', 'cancelled']);
    const b2b: any[] = [];
    const b2cs: any[] = [];
    const cdnr: any[] = [];
    const hsnSummary = new Map<string, any>();
    const docs: any[] = [];
    let taxableValue = 0;
    let taxValue = 0;
    let invoiceValue = 0;

    for (const invoice of inPeriod) {
      if (draftOrCancelled.has(invoice.status)) continue;
      const isCreditNote = invoice.type === 'credit_note';
      const buyerGstin = String(
        (invoice as any).buyer_gstin ??
          (Array.isArray(invoice.line_items) && (invoice.line_items[0] as any)?.buyer_gstin) ??
          '',
      ).toUpperCase();
      const entry = {
        invoice_number: invoice.invoice_number,
        invoice_date: String(invoice.invoice_date).slice(0, 10),
        buyer_gstin: buyerGstin,
        reverse_charge: false,
        taxable_value: Number(invoice.subtotal ?? 0),
        integrated_tax: 0,
        central_tax: 0,
        state_ut_tax: 0,
        invoice_value: Number(invoice.total_amount ?? 0),
        pos: String(invoice.shipping_address?.state ?? ''),
        status: invoice.status,
      };
      // Without per-invoice rate splits the ledger total is allocated to the
      // applicable head; IGST vs CGST/SGST depends on the seller/buyer state
      // pair captured on the tax profile at issue time.
      const tax = Number(invoice.tax_amount ?? 0);
      const sellerState = (await this.getProfile(orgId))?.state_code ?? '27';
      const buyerStateCode = String(invoice.shipping_address?.state ?? sellerState);
      const interState = buyerStateCode !== sellerState;
      entry.integrated_tax = interState ? tax : 0;
      entry.central_tax = interState ? 0 : tax / 2;
      entry.state_ut_tax = interState ? 0 : tax / 2;

      if (isCreditNote) cdnr.push({ ...entry, document_type: 'credit_note' });
      else if (buyerGstin) b2b.push(entry);
      else b2cs.push(entry);

      taxableValue += entry.taxable_value;
      taxValue += tax;
      invoiceValue += entry.invoice_value;
      docs.push({
        document_number: invoice.invoice_number,
        document_date: entry.invoice_date,
        document_type: isCreditNote ? 'credit_note' : 'invoice',
        status: invoice.status,
        total_value: entry.invoice_value,
      });

      for (const line of Array.isArray(invoice.line_items) ? invoice.line_items : []) {
        const hsn = String((line as any)?.hsn_code ?? (line as any)?.hsn ?? '');
        if (!hsn) continue;
        const bucket = hsnSummary.get(hsn) ?? {
          hsn_code: hsn,
          description: String((line as any)?.description ?? ''),
          unit: String((line as any)?.unit ?? 'pcs'),
          total_quantity: 0,
          total_value: 0,
          taxable_value: 0,
          tax_rate: Number((line as any)?.gst_rate ?? 0),
        };
        bucket.total_quantity += Number((line as any)?.quantity ?? 0);
        bucket.total_value += Number(
          (line as any)?.total_value ??
            Number((line as any)?.quantity ?? 0) * Number((line as any)?.unit_price ?? 0),
        );
        hsnSummary.set(hsn, bucket);
      }
    }

    return {
      period,
      seller_state_code: (await this.getProfile(orgId))?.state_code ?? '27',
      summary: {
        document_count: docs.length,
        b2b_count: b2b.length,
        b2cs_count: b2cs.length,
        credit_notes: cdnr.length,
        total_taxable_value: HALF_UP_ROUND(taxableValue),
        total_tax_value: HALF_UP_ROUND(taxValue),
        total_invoice_value: HALF_UP_ROUND(invoiceValue),
      },
      b2b,
      b2cs,
      cdnr,
      hsn_summary: [...hsnSummary.values()].map((row) => ({
        ...row,
        taxable_value: HALF_UP_ROUND(row.taxable_value || row.total_value),
      })),
      documents: docs,
    };
  }

  /* ---------------- TDS / TCS register ---------------- */

  async listTdsTcs(orgId: string, query: { kind?: string; period?: string } = {}) {
    const rows = await this.tdsTcsRepo.find({
      where: { organization_id: orgId },
      order: { entry_date: 'DESC' },
    });
    return rows.filter((row) => {
      if (query.kind && row.kind !== query.kind) return false;
      if (
        query.period &&
        !String(row.entry_date).startsWith(String(query.period))
      ) {
        return false;
      }
      return true;
    });
  }

  async createTdsTcsEntry(
    actor: Actor,
    body: Record<string, any>,
  ): Promise<GstTdsTcsEntry> {
    requireFields(body, ['section', 'kind', 'entry_date', 'party_name', 'amount'], 'TDS/TCS entry');
    const section = String(body.section) as GstTdsTcsSection;
    if (!GST_TDS_TCS_SECTIONS.includes(section)) {
      throw new BadRequestException('Unsupported TDS/TCS section');
    }
    const kind = String(body.kind);
    if (kind !== 'tds' && kind !== 'tcs') {
      throw new BadRequestException('kind must be tds or tcs');
    }
    const entryDate = requireDate(body.entry_date, 'entry_date');
    const taxableValue = Number(body.taxable_value ?? 0);
    const rate = Number(body.rate_percent ?? 0);
    let amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      // Derive the deduction from the rate when only the base is supplied.
      amount = HALF_UP_ROUND((taxableValue * rate) / 100);
    }
    if (amount <= 0) {
      throw new BadRequestException(
        'amount must be provided or derivable from rate_percent',
      );
    }

    const saved = await this.tdsTcsRepo.save({
      organization_id: actor.organization_id,
      section,
      kind,
      entry_date: entryDate.toISOString().slice(0, 10),
      party_name: String(body.party_name).slice(0, 200),
      party_gstin: String(body.party_gstin ?? '')
        .toUpperCase()
        .slice(0, 15),
      taxable_value: taxableValue,
      rate_percent: rate,
      amount,
      invoice_reference: String(body.invoice_reference ?? '').slice(0, 200),
      notes: String(body.notes ?? '').slice(0, 2000),
      created_by: actor.id,
    } as any);

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'gst.tds_tcs_create',
      resource_type: 'gst_tds_tcs_entries',
      resource_id: saved.id,
      metadata: { section, kind, amount },
    });
    return saved;
  }

  async tdsTcsSummary(orgId: string) {
    const rows = await this.tdsTcsRepo.find({
      where: { organization_id: orgId },
    });
    const bySection = new Map<string, { section: string; entries: number; amount: number }>();
    let tdsTotal = 0;
    let tcsTotal = 0;
    for (const row of rows) {
      if (row.kind === 'tds') tdsTotal += Number(row.amount);
      if (row.kind === 'tcs') tcsTotal += Number(row.amount);
      const bucket = bySection.get(row.section) ?? {
        section: row.section,
        entries: 0,
        amount: 0,
      };
      bucket.entries += 1;
      bucket.amount = HALF_UP_ROUND(bucket.amount + Number(row.amount));
      bySection.set(row.section, bucket);
    }
    return {
      entry_count: rows.length,
      tds_total: HALF_UP_ROUND(tdsTotal),
      tcs_total: HALF_UP_ROUND(tcsTotal),
      by_section: [...bySection.values()],
    };
  }

  /** Aggregate compliance KPIs for the workspace dashboard. */
  async getSummary(orgId: string) {
    const [profile, einvoices, ewayBills, tdsTcs] = await Promise.all([
      this.getProfile(orgId),
      this.eInvoiceRepo.find({ where: { organization_id: orgId } }),
      this.ewayRepo.find({ where: { organization_id: orgId } }),
      this.tdsTcsRepo.find({ where: { organization_id: orgId } }),
    ]);
    const activeEway = ewayBills.filter((bill) => bill.status === 'active');
    const expiringSoon = activeEway.filter((bill) => {
      const remaining =
        new Date(bill.valid_upto).getTime() - Date.now();
      return remaining >= 0 && remaining <= 86_400_000 * 2;
    });
    return {
      profile_configured: Boolean(profile),
      gstin: profile?.gstin ?? null,
      state_code: profile?.state_code ?? null,
      e_invoice_enabled: profile?.e_invoice_enabled ?? false,
      e_way_enabled: profile?.e_way_enabled ?? false,
      e_way_threshold: Number(profile?.e_way_threshold ?? 0),
      irn_generated: einvoices.filter((row) => row.status === 'generated').length,
      irn_cancelled: einvoices.filter((row) => row.status === 'cancelled').length,
      irn_invoiced_value: HALF_UP_ROUND(
        einvoices
          .filter((row) => row.status === 'generated')
          .reduce((sum, row) => sum + Number(row.total_invoice_value ?? 0), 0),
      ),
      eway_active: activeEway.length,
      eway_expiring_48h: expiringSoon.length,
      tds_total: HALF_UP_ROUND(
        tdsTcs.filter((r) => r.kind === 'tds').reduce((s, r) => s + Number(r.amount), 0),
      ),
      tcs_total: HALF_UP_ROUND(
        tdsTcs.filter((r) => r.kind === 'tcs').reduce((s, r) => s + Number(r.amount), 0),
      ),
      hsn_codes: await this.hsnRepo.count(),
    };
  }
}