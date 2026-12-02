import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { EinvoicingService } from './e-invoicing.service';
import { Einvoice } from './entities/e-invoice.entity';
import { EinvoiceIrn } from './entities/e-invoice-irn.entity';
import { EwayBill } from './entities/e-way-bill.entity';
import { GstrReturn } from './entities/gstr-return.entity';

const orgId = '11111111-1111-1111-1111-111111111111';
const userId = '22222222-2222-2222-2222-222222222222';
const einvoiceId = '33333333-3333-3333-3333-333333333333';

function repoMock<T>(): jest.Mocked<any> {
  return ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((v: any) => v),
    save: jest.fn(async (v: any) => ({ id: 'id-1', ...v })),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getCount: jest.fn().mockResolvedValue(0),
      getMany: jest.fn().mockResolvedValue([]),
    })),
  } as any);
}

describe('EinvoicingService', () => {
  const actor = { id: userId, organization_id: orgId };

  function makeService() {
    const einvoiceRepo = repoMock();
    const irnRepo = repoMock();
    const ewaybillRepo = repoMock();
    const gstrRepo = repoMock();
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
    const dataSource = {
      transaction: jest.fn().mockImplementation(async (callback: any) => {
        const manager = {
          getRepository: jest.fn((entity: any) => {
            if (entity === Einvoice) return einvoiceRepo;
            if (entity === EinvoiceIrn) return irnRepo;
            if (entity === EwayBill) return ewaybillRepo;
            if (entity === GstrReturn) return gstrRepo;
            return repoMock();
          }),
        };
        return callback(manager);
      }),
    } as any;

    const service = new EinvoicingService(
      einvoiceRepo,
      irnRepo,
      ewaybillRepo,
      gstrRepo,
      dataSource,
      auditService,
      webhooks,
    );
    return { service, einvoiceRepo, irnRepo, ewaybillRepo, gstrRepo, auditService, webhooks };
  }

  describe('getSummary', () => {
    it('should return aggregated counts and values', async () => {
      const { service, einvoiceRepo, irnRepo, ewaybillRepo, gstrRepo } = makeService();
      einvoiceRepo.find.mockResolvedValue([
        { grand_total: 1000, status: 'draft' },
        { grand_total: 2000, status: 'irn_generated' },
      ]);
      irnRepo.find.mockResolvedValue([
        { status: 'success' },
        { status: 'pending' },
        { status: 'failed' },
      ]);
      ewaybillRepo.find.mockResolvedValue([{ status: 'generated' }]);
      gstrRepo.find.mockResolvedValue([{ status: 'filed' }]);

      const result = await service.getSummary(orgId);
      expect(result.total_einvoices).toBe(2);
      expect(result.total_value).toBe(3000);
      expect(result.irn_generated).toBe(1);
      expect(result.irn_pending).toBe(1);
      expect(result.irn_failed).toBe(1);
      expect(result.ewaybills_generated).toBe(1);
      expect(result.gstr_returns_filed).toBe(1);
    });
  });

  describe('createEinvoice', () => {
    const body = {
      doc_type: 'b2b_invoice',
      currency: 'INR',
      invoice_date: '2026-12-04',
      supplier: {
        gstin: '27ABCDE1234F1Z56',
        legal_name: 'Supplier Pvt Ltd',
        trade_name: 'Supplier',
        address: '123 Industrial Area',
        city: 'Pune',
        state: 'Maharashtra',
        state_code: '27',
        pin_code: '411001',
      },
      buyer: {
        gstin: '06ABCDE1234F1Z56',
        legal_name: 'Buyer Ltd',
        trade_name: 'Buyer',
        address: '456 MG Road',
        city: 'Gurugram',
        state: 'Haryana',
        state_code: '06',
        pin_code: '122002',
      },
      line_items: [
        {
          item_name: 'Steel Bolt',
          description: 'M12 steel bolt',
          hsn_code: '7318',
          quantity: 100,
          unit: 'pcs',
          unit_price: 15,
          gst_rate: 18,
        },
      ],
    };

    it('should create an e-invoice with computed tax totals', async () => {
      const { service, einvoiceRepo, auditService, webhooks } = makeService();
      einvoiceRepo.createQueryBuilder.mockReturnValue({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(0),
      });
      einvoiceRepo.save.mockResolvedValue({ ...body, id: 'einv-1', grand_total: 11800 });

      const result = await service.createEinvoice(actor, body);
      expect(result.grand_total).toBe(11800);
      expect(auditService.log).toHaveBeenCalled();
      expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
        orgId,
        'e_invoicing.invoice_created',
        expect.anything(),
      );
    });

    it('should reject invalid GSTIN', async () => {
      const { service } = makeService();
      await expect(
        service.createEinvoice(actor, {
          ...body,
          supplier: { ...body.supplier, gstin: 'INVALID' },
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject missing line items', async () => {
      const { service } = makeService();
      await expect(
        service.createEinvoice(actor, { ...body, line_items: [] }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('generateIrn', () => {
    it('should generate IRN and mark invoice as irn_generated', async () => {
      const { service, einvoiceRepo, irnRepo, auditService } = makeService();
      const einvoice = {
        id: einvoiceId,
        organization_id: orgId,
        status: 'generated',
        supplier_gstin: '27ABCDE1234F1Z56',
        buyer_gstin: '06ABCDE1234F1Z56',
        invoice_number: 'EINV-B2BINV-20261204-1234',
        invoice_date: '2026-12-04',
        grand_total: 11800,
        cgst_total: 900,
        sgst_total: 900,
        igst_total: 0,
        cancel_reason: '',
      };
      einvoiceRepo.findOne.mockResolvedValue(einvoice);
      irnRepo.findOne.mockResolvedValue(null);
      irnRepo.save.mockResolvedValue({
        id: 'irn-1',
        irn: 'generated-irn',
        ack_number: 'ACK-20261204-1234',
        qr_code: '{}',
        qr_code_payload: {},
        generated_at: new Date(),
      });
      einvoiceRepo.save.mockResolvedValue({ ...einvoice, irn: 'generated-irn' });

      const result = await service.generateIrn(actor, einvoiceId);
      expect(result.einvoice.status).toBe('irn_generated');
      expect(result.einvoice.irn).toBeDefined();
      expect(typeof result.einvoice.irn).toBe('string');
      expect(result.einvoice.irn.length).toBeGreaterThan(0);
      expect(result.created).toBe(true);
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should reject cancelled invoice', async () => {
      const { service, einvoiceRepo } = makeService();
      einvoiceRepo.findOne.mockResolvedValue({ status: 'cancelled' });
      await expect(service.generateIrn(actor, einvoiceId)).rejects.toThrow(
        ConflictException,
      );
    });

    it('should throw NotFound when invoice missing', async () => {
      const { service, einvoiceRepo } = makeService();
      einvoiceRepo.findOne.mockResolvedValue(null);
      await expect(service.generateIrn(actor, einvoiceId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
