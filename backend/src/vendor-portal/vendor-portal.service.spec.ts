import { BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { VendorPortalService } from './vendor-portal.service';
import { VendorPortalUser } from './entities/vendor-portal-user.entity';
import { VendorPortalInvoice } from './entities/vendor-portal-invoice.entity';
import { VendorPortalPoAck } from './entities/vendor-portal-po-ack.entity';
import { VendorCatalogUpdateRequest } from './entities/vendor-catalog-update.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';

const orgId = '550e8400-e29b-41d4-a716-446655440001';
const userId = '550e8400-e29b-41d4-a716-446655440002';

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

describe('VendorPortalService', () => {
  const actor = { id: userId, organization_id: orgId };

  function makeService() {
    const userRepo = repoMock();
    const invoiceRepo = repoMock();
    const poAckRepo = repoMock();
    const catalogRepo = repoMock();
    const poRepo = repoMock();
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
    const dataSource = {
      transaction: jest.fn().mockImplementation(async (callback: any) => {
        const manager = {
          getRepository: jest.fn((entity: any) => {
            if (entity === VendorPortalUser) return userRepo;
            if (entity === VendorPortalInvoice) return invoiceRepo;
            if (entity === VendorPortalPoAck) return poAckRepo;
            if (entity === VendorCatalogUpdateRequest) return catalogRepo;
            if (entity === PurchaseOrder) return poRepo;
            return repoMock();
          }),
        };
        return callback(manager);
      }),
    } as any;

    const service = new VendorPortalService(
      userRepo,
      invoiceRepo,
      poAckRepo,
      catalogRepo,
      poRepo,
      dataSource,
      auditService,
      webhooks,
    );
    return { service, userRepo, invoiceRepo, poAckRepo, catalogRepo, poRepo, auditService, webhooks };
  }

  describe('getSummary', () => {
    it('should return aggregated counts', async () => {
      const { service, userRepo, invoiceRepo, poAckRepo, catalogRepo } = makeService();
      userRepo.find.mockResolvedValue([
        { status: 'active' },
        { status: 'invited' },
        { status: 'active' },
      ]);
      invoiceRepo.find.mockResolvedValue([
        { status: 'submitted' },
        { status: 'approved' },
        { status: 'paid' },
      ]);
      poAckRepo.find.mockResolvedValue([
        { status: 'pending' },
        { status: 'acknowledged' },
      ]);
      catalogRepo.find.mockResolvedValue([{ status: 'submitted' }]);

      const result = await service.getSummary(orgId);
      expect(result.total_portal_users).toBe(3);
      expect(result.active_portal_users).toBe(2);
      expect(result.invited_portal_users).toBe(1);
      expect(result.total_invoices).toBe(3);
      expect(result.paid_invoices).toBe(1);
      expect(result.pending_po_acks).toBe(1);
    });
  });

  describe('inviteUser', () => {
    const body = {
      email: 'vendor@example.com',
      full_name: 'Vendor User',
      role: 'vendor_user',
    };

    it('should invite a new user', async () => {
      const { service, userRepo, auditService, webhooks } = makeService();
      userRepo.findOne.mockResolvedValue(null);
      userRepo.save.mockResolvedValue({ id: 'user-1', ...body, status: 'invited' });

      const result = await service.inviteUser(actor, body);
      expect(result.status).toBe('invited');
      expect(auditService.log).toHaveBeenCalled();
      expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
        orgId,
        'vendor_portal.user_invited',
        expect.anything(),
      );
    });

    it('should reject invalid email', async () => {
      const { service, userRepo } = makeService();
      userRepo.findOne.mockResolvedValue(null);
      await expect(
        service.inviteUser(actor, { ...body, email: 'invalid-email' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject duplicate email', async () => {
      const { service, userRepo } = makeService();
      userRepo.findOne.mockResolvedValue({ id: 'existing' });
      await expect(service.inviteUser(actor, body)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('submitInvoice', () => {
    const body = {
      supplier_id: '550e8400-e29b-41d4-a716-446655440003',
      invoice_number: 'INV-2026-001',
      line_items: [
        {
          description: 'Steel bolts',
          quantity: 100,
          unit_price: 15,
          gst_rate: 18,
        },
      ],
    };

    it('should submit invoice with computed totals', async () => {
      const { service, invoiceRepo, auditService } = makeService();
      invoiceRepo.findOne.mockResolvedValue(null);
      invoiceRepo.save.mockResolvedValue({ id: 'inv-1', ...body, status: 'submitted', grand_total: 1770 });

      const result = await service.submitInvoice(actor, body);
      expect(result.status).toBe('submitted');
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should reject duplicate invoice number', async () => {
      const { service, invoiceRepo } = makeService();
      invoiceRepo.findOne.mockResolvedValue({ id: 'existing' });
      await expect(service.submitInvoice(actor, body)).rejects.toThrow(
        ConflictException,
      );
    });

    it('should reject missing line items', async () => {
      const { service, invoiceRepo } = makeService();
      invoiceRepo.findOne.mockResolvedValue(null);
      await expect(
        service.submitInvoice(actor, { ...body, line_items: [] }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('acknowledgePo', () => {
    const body = {
      supplier_id: '550e8400-e29b-41d4-a716-446655440003',
      po_number: 'PO-2026-001',
      line_items_ack: [
        {
          po_line_id: 'line-1',
          sku: 'SKU-001',
          acknowledged_quantity: 100,
          confirmed_delivery_date: '2026-12-15',
        },
      ],
    };

    it('should acknowledge PO', async () => {
      const { service, poAckRepo, auditService } = makeService();
      poAckRepo.findOne.mockResolvedValue(null);
      poAckRepo.save.mockResolvedValue({ id: 'ack-1', ...body, status: 'acknowledged' });

      const result = await service.acknowledgePo(actor, body);
      expect(result.status).toBe('acknowledged');
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should reject duplicate PO number', async () => {
      const { service, poAckRepo } = makeService();
      poAckRepo.findOne.mockResolvedValue({ id: 'existing' });
      await expect(service.acknowledgePo(actor, body)).rejects.toThrow(
        ConflictException,
      );
    });
  });
});
