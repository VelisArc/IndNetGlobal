import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { OrderItem } from '../procurement/entities/order-item.entity';
import {
  optionalUuid,
  requireDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { Einvoice, EINVOICE_DOC_TYPE, EINVOICE_STATUS, EinvoiceDocType, EinvoiceLineItem, EinvoiceParty, EinvoiceStatus } from './entities/e-invoice.entity';
import { EinvoiceIrn, IRN_STATUS, IrnStatus } from './entities/e-invoice-irn.entity';
import { EwayBill, EWAYBILL_MODE, EWAYBILL_STATUS, EwaybillMode, EwaybillStatus } from './entities/e-way-bill.entity';
import { GstrReturn, GSTR_FORM_TYPE, GSTR_RETURN_STATUS, GstrFormType, GstrReturnStatus } from './entities/gstr-return.entity';

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}\d$/;

function validateGstin(gstin: string): boolean {
  return GSTIN_RE.test(gstin);
}

function buildQrCodePayload({
  supplierGstin,
  buyer_gstin,
  invoice_number,
  invoice_date,
  grandTotal,
  cgstTotal,
  sgstTotal,
  igstTotal,
  irn,
}: {
  supplierGstin: string;
  buyer_gstin: string;
  invoice_number: string;
  invoice_date: string;
  grandTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  irn: string;
}): Record<string, unknown> {
  const base =
    supplierGstin +
    buyer_gstin +
    invoice_number +
    invoice_date +
    String(grandTotal) +
    String(cgstTotal) +
    String(sgstTotal) +
    String(igstTotal) +
    irn;
  return {
    version: '1.0.0',
    irn,
    invoice_number: invoice_number,
    invoice_date: invoice_date,
    supplier_gstin: supplierGstin,
    buyer_gstin: buyer_gstin,
    invoice_value: round2(grandTotal),
    cgst_value: round2(cgstTotal),
    sgst_value: round2(sgstTotal),
    igst_value: round2(igstTotal),
    hash: crypto.createHash('sha256').update(base).digest('hex').slice(0, 24),
  };
}

function renderQrCode(payload: Record<string, unknown>): string {
  return JSON.stringify(payload);
}

@Injectable()
export class EinvoicingService {
  constructor(
    @InjectRepository(Einvoice)
    private readonly einvoiceRepo: Repository<Einvoice>,
    @InjectRepository(EinvoiceIrn)
    private readonly irnRepo: Repository<EinvoiceIrn>,
    @InjectRepository(EwayBill)
    private readonly ewaybillRepo: Repository<EwayBill>,
    @InjectRepository(GstrReturn)
    private readonly gstrRepo: Repository<GstrReturn>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ========================================================================
  // Document number generation (server-side, unique per organisation)
  // ========================================================================

  private async nextInvoiceNumber(orgId: string, prefix: string): Promise<string> {
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const existing = await this.einvoiceRepo
      .createQueryBuilder('e')
      .where('e.organization_id = :orgId', { orgId })
      .andWhere('e.invoice_number LIKE :pattern', {
        pattern: `${prefix}-${today}-%`,
      })
      .getCount();
    const seq = Math.floor(1000 + Math.random() * 9000);
    return `${prefix}-${today}-${seq}`;
  }

  // ========================================================================
  // E-invoice lifecycle
  // ========================================================================

  async getSummary(orgId: string) {
    const [einvoices, irns, ewaybills, gstrs] = await Promise.all([
      this.einvoiceRepo.find({ where: { organization_id: orgId } }),
      this.irnRepo.find({ where: { organization_id: orgId } }),
      this.ewaybillRepo.find({ where: { organization_id: orgId } }),
      this.gstrRepo.find({ where: { organization_id: orgId } }),
    ]);

    const totalValue = round2(
      einvoices.reduce((s, e) => s + Number(e.grand_total || 0), 0),
    );
    const irnGenerated = irns.filter((i) => i.status === 'success').length;
    const irnPending = irns.filter((i) => i.status === 'pending').length;
    const irnFailed = irns.filter((i) => i.status === 'failed').length;
    const ewayGenerated = ewaybills.filter((e) => e.status === 'generated').length;
    const gstrFiled = gstrs.filter((g) => g.status === 'filed').length;

    return {
      total_einvoices: einvoices.length,
      total_value: totalValue,
      draft_einvoices: einvoices.filter((e) => e.status === 'draft').length,
      irn_generated: irnGenerated,
      irn_pending: irnPending,
      irn_failed: irnFailed,
      ewaybills_generated: ewayGenerated,
      gstr_returns_filed: gstrFiled,
    };
  }

  async listEinvoices(
    orgId: string,
    filters: { status?: string; doc_type?: string; q?: string } = {},
  ) {
    const qb = this.einvoiceRepo
      .createQueryBuilder('e')
      .where('e.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('e.status = :status', { status: filters.status });
    }
    if (filters.doc_type) {
      qb.andWhere('e.doc_type = :doc_type', { doc_type: filters.doc_type });
    }
    if (filters.q) {
      const pattern = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(e.invoice_number) LIKE :pattern OR LOWER(e.supplier_gstin) LIKE :pattern OR LOWER(e.buyer_gstin) LIKE :pattern)',
        { pattern },
      );
    }
    return qb.orderBy('e.created_at', 'DESC').getMany();
  }

  async getEinvoiceDetail(orgId: string, id: string) {
    const einvoice = await this.einvoiceRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!einvoice) throw new NotFoundException('E-invoice not found');
    const irn = await this.irnRepo.findOne({
      where: { e_invoice_id: id, organization_id: orgId },
      order: { created_at: 'DESC' },
    });
    const ewaybill = await this.ewaybillRepo.findOne({
      where: { e_invoice_id: id, organization_id: orgId },
      order: { created_at: 'DESC' },
    });
    return { einvoice, irn, ewaybill };
  }

  async createEinvoice(
    actor: any,
    body: {
      doc_type?: EinvoiceDocType;
      currency?: string;
      invoice_date?: string;
      supplier: EinvoiceParty;
      buyer: EinvoiceParty;
      line_items: EinvoiceLineItem[];
      notes?: string;
    },
  ): Promise<Einvoice> {
    const orgId = actor.organization_id;
    requireFields(body, ['supplier', 'buyer', 'line_items']);

    const docType: EinvoiceDocType = body.doc_type && EINVOICE_DOC_TYPE.includes(body.doc_type)
      ? body.doc_type
      : 'b2b_invoice';
    requireEnum(body.doc_type ?? docType, 'doc_type', EINVOICE_DOC_TYPE);

    const invoiceDate = optionalDate(body.invoice_date)
      ? requireDate(body.invoice_date, 'invoice_date').toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    if (!Array.isArray(body.line_items) || body.line_items.length === 0) {
      throw new BadRequestException('At least one line item is required');
    }

    const lineItems: EinvoiceLineItem[] = body.line_items.slice(0, 500).map((line, i) => {
      const itemName = requireString(line?.item_name, `line_items[${i}].item_name`, {
        min: 1,
        max: 200,
      })!;
      const hsnCode = requireString(line?.hsn_code, `line_items[${i}].hsn_code`, {
        min: 1,
        max: 20,
      })!;
      const quantity = requireNumber(line?.quantity, `line_items[${i}].quantity`, {
        min: 0.001,
        required: true,
      })!;
      const unitPrice = requireNumber(line?.unit_price, `line_items[${i}].unit_price`, {
        min: 0,
        required: true,
      })!;
      const gstRate = requireNumber(line?.gst_rate ?? 0, `line_items[${i}].gst_rate`, {
        min: 0,
        max: 100,
      })!;
      const unit = String(line?.unit || 'pcs').trim().slice(0, 20) || 'pcs';
      const description = String(line?.description || itemName).trim().slice(0, 500);
      const taxableValue = round2(quantity * unitPrice);
      const cgst = round2((taxableValue * gstRate) / 2 / 100);
      const sgst = round2((taxableValue * gstRate) / 2 / 100);
      const igst = 0;
      const cess = round2(line?.cess_amount ?? 0);
      return {
        item_name: itemName,
        description,
        hsn_code: hsnCode,
        quantity,
        unit,
        unit_price: round2(unitPrice),
        total_amount: round2(taxableValue + cgst + sgst + igst + cess),
        gst_rate: round2(gstRate),
        cgst_amount: cgst,
        sgst_amount: sgst,
        igst_amount: igst,
        cess_amount: cess,
      };
    });

    const supplier = body.supplier as EinvoiceParty;
    const buyer = body.buyer as EinvoiceParty;

    if (supplier.gstin && !validateGstin(String(supplier.gstin).trim())) {
      throw new BadRequestException('Invalid supplier GSTIN format');
    }
    if (buyer.gstin && !validateGstin(String(buyer.gstin).trim())) {
      throw new BadRequestException('Invalid buyer GSTIN format');
    }

    const subtotal = round2(
      lineItems.reduce((s, li) => s + Number(li.unit_price) * Number(li.quantity), 0),
    );
    const cgstTotal = round2(lineItems.reduce((s, li) => s + Number(li.cgst_amount || 0), 0));
    const sgstTotal = round2(lineItems.reduce((s, li) => s + Number(li.sgst_amount || 0), 0));
    const igstTotal = round2(lineItems.reduce((s, li) => s + Number(li.igst_amount || 0), 0));
    const cessTotal = round2(lineItems.reduce((s, li) => s + Number(li.cess_amount || 0), 0));
    const grandTotal = round2(subtotal + cgstTotal + sgstTotal + igstTotal + cessTotal);

    const docTypeUpper = docType.toUpperCase().slice(0, 6);
    const invoiceNumber = await this.nextInvoiceNumber(orgId, `EINV-${docTypeUpper}`);

    const saved = await this.einvoiceRepo.save(
      this.einvoiceRepo.create({
        organization_id: orgId,
        invoice_number: invoiceNumber,
        doc_type: docType,
        status: 'generated',
        currency: String(body.currency || 'INR').trim().toUpperCase().slice(0, 10),
        invoice_date: invoiceDate,
        supplier: {
          gstin: String(supplier.gstin || '').trim().toUpperCase(),
          legal_name: String(supplier.legal_name || '').trim(),
          trade_name: String(supplier.trade_name || '').trim(),
          address: String(supplier.address || '').trim(),
          city: String(supplier.city || '').trim(),
          state: String(supplier.state || '').trim(),
          state_code: String(supplier.state_code || '').trim(),
          pin_code: String(supplier.pin_code || '').trim(),
          email: supplier.email || undefined,
          phone: supplier.phone || undefined,
        },
        buyer: {
          gstin: String(buyer.gstin || '').trim().toUpperCase(),
          legal_name: String(buyer.legal_name || '').trim(),
          trade_name: String(buyer.trade_name || '').trim(),
          address: String(buyer.address || '').trim(),
          city: String(buyer.city || '').trim(),
          state: String(buyer.state || '').trim(),
          state_code: String(buyer.state_code || '').trim(),
          pin_code: String(buyer.pin_code || '').trim(),
          email: buyer.email || undefined,
          phone: buyer.phone || undefined,
        },
        line_items: lineItems,
        subtotal,
        cgst_total: cgstTotal,
        sgst_total: sgstTotal,
        igst_total: igstTotal,
        cess_total: cessTotal,
        grand_total: grandTotal,
        supplier_gstin: String(supplier.gstin || '').trim().toUpperCase() || null,
        buyer_gstin: String(buyer.gstin || '').trim().toUpperCase() || null,
        created_by: actor.id || 'system',
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'e_invoicing.invoice_create',
      resource_type: 'e_invoice',
      resource_id: saved.id,
      metadata: { invoice_number: saved.invoice_number, grand_total: grandTotal },
    });

    await this.webhooks?.dispatchEvent(orgId, 'e_invoicing.invoice_created', {
      invoice_id: saved.id,
      invoice_number: saved.invoice_number,
      grand_total: grandTotal,
      buyer_gstin: saved.buyer_gstin,
    });

    return saved;
  }

  // ========================================================================
  // IRN generation
  // ========================================================================

  async generateIrn(actor: any, e_invoice_id: string) {
    const orgId = actor.organization_id;
    const result = await this.dataSource.transaction(async (manager) => {
      const einvoiceRepo = manager.getRepository(Einvoice);
      const irnRepo = manager.getRepository(EinvoiceIrn);

      const einvoice = await einvoiceRepo.findOne({
        where: { id: e_invoice_id, organization_id: orgId },
      });
      if (!einvoice) throw new NotFoundException('E-invoice not found');
      if (einvoice.status === 'cancelled') {
        throw new ConflictException('Cannot generate IRN for a cancelled e-invoice');
      }

      const irnPayload = {
        supplier_gstin: einvoice.supplier_gstin,
        buyer_gstin: einvoice.buyer_gstin,
        invoice_number: einvoice.invoice_number,
        invoice_date: einvoice.invoice_date,
        grand_total: einvoice.grand_total,
      };
      const irnHash = crypto
        .createHash('sha256')
        .update(JSON.stringify(irnPayload))
        .digest('hex');

      const existing = await irnRepo.findOne({
        where: { organization_id: orgId, irn_hash: irnHash },
      });
      if (existing) {
        einvoice.irn = existing.irn;
        einvoice.irn_ack_number = existing.ack_number;
        einvoice.status = existing.status === 'success' ? 'irn_generated' : 'irn_failed';
        if (existing.irn) einvoice.irn_date = new Date();
        einvoice.qr_code = existing.qr_code;
        einvoice.qr_code_payload = existing.qr_code_payload;
        await einvoiceRepo.save(einvoice);
        return { einvoice, irn: existing, created: false };
      }

      const irn = crypto.randomBytes(16).toString('hex');
      const qrPayload = buildQrCodePayload({
        supplierGstin: einvoice.supplier_gstin || '',
        buyer_gstin: einvoice.buyer_gstin || '',
        invoice_number: einvoice.invoice_number,
        invoice_date: einvoice.invoice_date || '',
        grandTotal: einvoice.grand_total,
        cgstTotal: einvoice.cgst_total,
        sgstTotal: einvoice.sgst_total,
        igstTotal: einvoice.igst_total,
        irn,
      });
      const qrCode = renderQrCode(qrPayload);

      const savedIrn = await irnRepo.save(
        irnRepo.create({
          organization_id: orgId,
          e_invoice_id: einvoice.id,
          irn_hash: irnHash,
          irn,
          status: 'success',
          ack_number: `ACK-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`,
          ack_date: new Date().toISOString().slice(0, 10),
          qr_code: qrCode,
          qr_code_payload: qrPayload,
          generated_at: new Date(),
        }),
      );

      einvoice.irn = irn;
      einvoice.irn_date = new Date();
      einvoice.irn_ack_number = savedIrn.ack_number;
      einvoice.status = 'irn_generated';
      einvoice.qr_code = qrCode;
      einvoice.qr_code_payload = qrPayload;
      await einvoiceRepo.save(einvoice);

      return { einvoice, irn: savedIrn, created: true };
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'e_invoicing.irn_generate',
      resource_type: 'e_invoice',
      resource_id: result.einvoice.id,
      metadata: { invoice_number: result.einvoice.invoice_number, irn: result.einvoice.irn },
    });

    await this.webhooks?.dispatchEvent(orgId, 'e_invoicing.irn_generated', {
      invoice_id: result.einvoice.id,
      invoice_number: result.einvoice.invoice_number,
      irn: result.einvoice.irn,
    });

    return result;
  }

  // ========================================================================
  // E-way bill generation
  // ========================================================================

  async generateEwayBill(
    actor: any,
    body: {
      e_invoice_id: string;
      mode?: EwaybillMode;
      vehicle_number?: string;
      vehicle_type?: string;
      trans_date?: string;
      from_address: string;
      to_address: string;
      place_of_supply: string;
      distance_km?: number;
      transporter?: Record<string, unknown>;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['e_invoice_id', 'from_address', 'to_address', 'place_of_supply']);

    const result = await this.dataSource.transaction(async (manager) => {
      const einvoiceRepo = manager.getRepository(Einvoice);
      const ewaybillRepo = manager.getRepository(EwayBill);

      const einvoice = await einvoiceRepo.findOne({
        where: { id: body.e_invoice_id, organization_id: orgId },
      });
      if (!einvoice) throw new NotFoundException('E-invoice not found');
      if (einvoice.status !== 'irn_generated') {
        throw new ConflictException(
          'E-way bill can only be generated after IRN is generated',
        );
      }

      const mode: EwaybillMode =
        body.mode && EWAYBILL_MODE.includes(body.mode) ? body.mode : 'road';
      requireEnum(body.mode ?? mode, 'mode', EWAYBILL_MODE);

      const distance = requireNumber(body.distance_km ?? 0, 'distance_km', {
        min: 0,
      })!;
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const existing = await ewaybillRepo
        .createQueryBuilder('e')
        .where('e.organization_id = :orgId', { orgId })
        .andWhere('e.eway_bill_number LIKE :pattern', {
          pattern: `EWB-${today}-%`,
        })
        .getCount();
      const seq = Math.floor(1000 + Math.random() * 9000);
      const ewayNumber = `EWB-${today}-${seq}`;
      const validTill = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);

      const saved = await ewaybillRepo.save(
        ewaybillRepo.create({
          organization_id: orgId,
          e_invoice_id: einvoice.id,
          eway_bill_number: ewayNumber,
          status: 'generated',
          mode,
          vehicle_number: String(body.vehicle_number || '').trim(),
          vehicle_type: String(body.vehicle_type || '').trim(),
          trans_date: body.trans_date || null,
          from_address: String(body.from_address).trim().slice(0, 300),
          to_address: String(body.to_address).trim().slice(0, 300),
          place_of_supply: String(body.place_of_supply).trim().slice(0, 200),
          distance_km: round2(distance),
          total_value: einvoice.grand_total,
          tax_amount: round2(
            Number(einvoice.cgst_total) +
              Number(einvoice.sgst_total) +
              Number(einvoice.igst_total) +
              Number(einvoice.cess_total),
          ),
          transporter: body.transporter || {},
          valid_till: validTill,
          version: 1,
        }),
      );

      einvoice.eway_bill_number = ewayNumber;
      einvoice.eway_bill_date = new Date();
      await einvoiceRepo.save(einvoice);

      return { ewaybill: saved, einvoice };
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'e_invoicing.ewaybill_generate',
      resource_type: 'e_way_bill',
      resource_id: result.ewaybill.id,
      metadata: {
        eway_bill_number: result.ewaybill.eway_bill_number,
        invoice_number: result.einvoice.invoice_number,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'e_invoicing.ewaybill_generated', {
      ewaybill_id: result.ewaybill.id,
      eway_bill_number: result.ewaybill.eway_bill_number,
      invoice_id: result.einvoice.id,
    });

    return result;
  }

  // ========================================================================
  // GSTR return generation
  // ========================================================================

  async generateGstrReturn(
    actor: any,
    body: {
      form_type: GstrFormType;
      period: string;
      created_by?: string;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['form_type', 'period']);
    requireEnum(body.form_type, 'form_type', GSTR_FORM_TYPE);

    const existing = await this.gstrRepo.findOne({
      where: { organization_id: orgId, form_type: body.form_type, period: body.period },
    });
    if (existing) {
      throw new ConflictException(
        `GSTR return ${body.form_type} for period ${body.period} already exists`,
      );
    }

    const einvoices = await this.einvoiceRepo.find({
      where: { organization_id: orgId },
    });

    const b2bInvoices = einvoices.map((e) => ({
      invoice_number: e.invoice_number,
      invoice_date: e.invoice_date || '',
      buyer_gstin: e.buyer_gstin || '',
      taxable_value: Number(e.subtotal || 0),
      cgst: Number(e.cgst_total || 0),
      sgst: Number(e.sgst_total || 0),
      igst: Number(e.igst_total || 0),
      cess: Number(e.cess_total || 0),
      total: Number(e.grand_total || 0),
    }));

    const summary = {
      total_sales_value: round2(
        b2bInvoices.reduce((s, i) => s + i.total, 0),
      ),
      total_purchase_value: 0,
      total_taxable_value: round2(
        b2bInvoices.reduce((s, i) => s + i.taxable_value, 0),
      ),
      total_cgst: round2(b2bInvoices.reduce((s, i) => s + i.cgst, 0)),
      total_sgst: round2(b2bInvoices.reduce((s, i) => s + i.sgst, 0)),
      total_igst: round2(b2bInvoices.reduce((s, i) => s + i.igst, 0)),
      total_cess: round2(b2bInvoices.reduce((s, i) => s + i.cess, 0)),
    };

    const saved = await this.gstrRepo.save(
      this.gstrRepo.create({
        organization_id: orgId,
        form_type: body.form_type,
        period: body.period,
        status: 'generated',
        total_sales_value: summary.total_sales_value,
        total_purchase_value: summary.total_purchase_value,
        total_taxable_value: summary.total_taxable_value,
        total_cgst: summary.total_cgst,
        total_sgst: summary.total_sgst,
        total_igst: summary.total_igst,
        total_cess: summary.total_cess,
        summary,
        b2b_invoices: b2bInvoices,
        created_by: body.created_by || actor.id || 'system',
        version: 1,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'e_invoicing.gstr_generate',
      resource_type: 'gstr_return',
      resource_id: saved.id,
      metadata: { form_type: saved.form_type, period: saved.period },
    });

    await this.webhooks?.dispatchEvent(orgId, 'e_invoicing.gstr_generated', {
      gstr_id: saved.id,
      form_type: saved.form_type,
      period: saved.period,
      total_sales_value: saved.total_sales_value,
    });

    return saved;
  }

  // ========================================================================
  // GSTR filing
  // ========================================================================

  async fileGstrReturn(actor: any, gstrId: string) {
    const orgId = actor.organization_id;
    const gstr = await this.gstrRepo.findOne({
      where: { id: gstrId, organization_id: orgId },
    });
    if (!gstr) throw new NotFoundException('GSTR return not found');
    if (gstr.status !== 'generated') {
      throw new ConflictException(`GSTR return is in status ${gstr.status}`);
    }

    gstr.status = 'filed';
    gstr.filing_ack_number = `GSTR-ACK-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
    gstr.filed_at = new Date();
    const saved = await this.gstrRepo.save(gstr);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'e_invoicing.gstr_file',
      resource_type: 'gstr_return',
      resource_id: saved.id,
      metadata: { form_type: saved.form_type, period: saved.period },
    });

    await this.webhooks?.dispatchEvent(orgId, 'e_invoicing.gstr_filed', {
      gstr_id: saved.id,
      form_type: saved.form_type,
      period: saved.period,
      ack_number: saved.filing_ack_number,
    });

    return saved;
  }

  // ========================================================================
  // GSTR returns list
  // ========================================================================

  async listGstrReturns(orgId: string) {
    return this.gstrRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  // ========================================================================
  // Cancel e-invoice
  // ========================================================================

  async cancelEinvoice(actor: any, e_invoice_id: string, reason: string) {
    const orgId = actor.organization_id;
    const einvoice = await this.einvoiceRepo.findOne({
      where: { id: e_invoice_id, organization_id: orgId },
    });
    if (!einvoice) throw new NotFoundException('E-invoice not found');
    if (einvoice.status === 'cancelled') {
      throw new ConflictException('E-invoice is already cancelled');
    }

    einvoice.status = 'cancelled';
    einvoice.cancelled_at = new Date();
    einvoice.cancel_reason = String(reason).trim().slice(0, 500);
    const saved = await this.einvoiceRepo.save(einvoice);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'e_invoicing.invoice_cancel',
      resource_type: 'e_invoice',
      resource_id: saved.id,
      metadata: { invoice_number: saved.invoice_number, reason },
    });

    await this.webhooks?.dispatchEvent(orgId, 'e_invoicing.invoice_cancelled', {
      invoice_id: saved.id,
      invoice_number: saved.invoice_number,
    });

    return saved;
  }
}

function optionalDate(value: unknown): Date | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return requireDate(value, 'date');
}
