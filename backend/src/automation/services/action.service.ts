import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Quote } from '../../procurement/entities/quote.entity';
import { QuoteRequest } from '../../procurement/entities/quote-request.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Approval } from '../../procurement/entities/approval.entity';
import { InventoryItem, Warehouse } from '../../inventory/entities';
import { Shipment } from '../../shipment/entities/shipment.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { NotificationService } from '../../notifications/services/notification.service';
import { AiAssistantService } from '../../ai-assistant/ai-assistant.service';

export interface ActionContext {
  automation_id: string;
  execution_id: string;
  organization_id: string;
  variables: Record<string, any>;
  step_outputs: Record<string, any>;
}

interface ActionResult {
  success: boolean;
  output?: Record<string, any>;
  error?: string;
}

@Injectable()
export class ActionService {
  private readonly logger = new Logger(ActionService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(Quote)
    private readonly quoteRepo: Repository<Quote>,
    @InjectRepository(QuoteRequest)
    private readonly rfqRepo: Repository<QuoteRequest>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(Approval)
    private readonly approvalRepo: Repository<Approval>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
    @InjectRepository(Warehouse)
    private readonly warehouseRepo: Repository<Warehouse>,
    @InjectRepository(Shipment)
    private readonly shipmentRepo: Repository<Shipment>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly notificationService: NotificationService,
    private readonly aiAssistant: AiAssistantService,
  ) {}

  async execute(
    actionType: string,
    input: Record<string, any>,
    context: ActionContext,
  ): Promise<ActionResult> {
    this.logger.debug(`Executing action: ${actionType}`);

    try {
      switch (actionType) {
        // Procurement actions
        case 'create_rfq':
          return this.createRfq(input, context);
        case 'create_quote':
          return this.createQuote(input, context);
        case 'compare_quotes':
          return this.compareQuotes(input, context);
        case 'create_po':
          return this.createPo(input, context);
        case 'send_po':
          return this.sendPo(input, context);
        case 'approve_po':
          return this.approvePo(input, context);
        case 'create_approval':
          return this.createApproval(input, context);

        // Inventory actions
        case 'check_stock':
          return this.checkStock(input, context);
        case 'create_replenishment':
          return this.createReplenishment(input, context);
        case 'adjust_inventory':
          return this.adjustInventory(input, context);
        case 'transfer_stock':
          return this.transferStock(input, context);

        // Shipment actions
        case 'create_shipment':
          return this.createShipment(input, context);
        case 'track_shipment':
          return this.trackShipment(input, context);
        case 'update_shipment_status':
          return this.updateShipmentStatus(input, context);

        // Supplier actions
        case 'create_supplier':
          return this.createSupplier(input, context);
        case 'evaluate_supplier':
          return this.evaluateSupplier(input, context);
        case 'update_supplier_score':
          return this.updateSupplierScore(input, context);

        // Notification actions
        case 'send_notification':
          return this.sendNotification(input, context);
        case 'send_email':
          return this.sendEmail(input, context);

        // AI actions
        case 'ai_analyze':
          return this.aiAnalyze(input, context);
        case 'ai_generate':
          return this.aiGenerate(input, context);

        // Data actions
        case 'create_record':
          return this.createRecord(input, context);
        case 'update_record':
          return this.updateRecord(input, context);
        case 'delete_record':
          return this.deleteRecord(input, context);
        case 'query_data':
          return this.queryData(input, context);

        // Integration actions
        case 'http_request':
          return this.httpRequest(input, context);
        case 'webhook_call':
          return this.webhookCall(input, context);

        default:
          return { success: false, error: `Unknown action type: ${actionType}` };
      }
    } catch (error) {
      this.logger.error(`Action ${actionType} failed:`, error);
      return { success: false, error: error.message };
    }
  }

  // Procurement Actions
  private async createRfq(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    const rfq = this.rfqRepo.create({
      organization_id: context.organization_id,
      title: input.title || 'Auto-generated RFQ',
      message: input.message,
      status: 'draft',
      category: input.category,
      priority: input.priority || 'medium',
      expected_delivery: input.expected_delivery
        ? new Date(input.expected_delivery).toISOString().slice(0, 10)
        : null,
      shipping_terms: input.shipping_terms,
      payment_terms: input.payment_terms,
      invited_supplier_ids: input.supplier_ids ?? input.invited_supplier_ids,
    });

    const saved = await this.rfqRepo.save(rfq);
    return { success: true, output: { rfq_id: saved.id, rfq_number: saved.id } };
  }

  private async createQuote(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    // Implementation for creating quote
    return { success: true, output: { quote_id: 'generated' } };
  }

  private async compareQuotes(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    const quoteIds = input.quote_ids || [];
    if (quoteIds.length < 2) {
      return { success: false, error: 'At least 2 quotes required for comparison' };
    }

    const quotes = await this.quoteRepo.findByIds(quoteIds);
    // AI-powered comparison would go here
    const comparison = {
      best_value: quotes[0].id,
      price_difference: 0,
      recommendation: 'Quote comparison completed',
    };

    return { success: true, output: { comparison } };
  }

  private async createPo(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    const po = this.poRepo.create({
      organization_id: context.organization_id,
      po_number: input.po_number || `PO-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      supplier_id: input.supplier_id,
      status: input.status || 'draft',
      total_amount: input.total_amount,
      currency: input.currency || 'INR',
      payment_terms: input.payment_terms,
      delivery_date: input.delivery_date
        ? new Date(input.delivery_date).toISOString().slice(0, 10)
        : null,
      shipping_address: input.shipping_address,
      billing_address: input.billing_address,
      notes: input.notes,
    });

    const saved = await this.poRepo.save(po);
    return { success: true, output: { po_id: saved.id, po_number: saved.id } };
  }

  private async sendPo(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    const poId = input.po_id;
    const po = await this.poRepo.findOne({ where: { id: poId, organization_id: context.organization_id } });

    if (!po) return { success: false, error: 'PO not found' };

    po.status = 'sent';
    await this.poRepo.save(po);

    // Send notification to supplier
    await this.notificationService.sendNotification({
      organization_id: context.organization_id,
      user_ids: [], // Supplier users
      type: 'po_sent',
      title: `Purchase Order ${po.id} Sent`,
      message: `PO ${po.id} has been sent for your acknowledgement`,
      priority: 'high',
      channels: ['email', 'in_app'],
    });

    return { success: true, output: { po_id: po.id, status: 'sent' } };
  }

  private async approvePo(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    const poId = input.po_id;
    const po = await this.poRepo.findOne({ where: { id: poId, organization_id: context.organization_id } });

    if (!po) return { success: false, error: 'PO not found' };

    po.status = 'approved';
    await this.poRepo.save(po);

    return { success: true, output: { po_id: po.id, status: 'approved' } };
  }

  private async createApproval(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    const approval = this.approvalRepo.create({
      organization_id: context.organization_id,
      resource_type: input.resource_type,
      resource_id: input.resource_id,
      requested_by_user_id: input.requested_by || context.variables.user_id,
      approver_user_id: input.approver_id,
      status: 'pending',
      priority: input.priority || 'medium',
      metadata: input.metadata,
    });

    const saved = await this.approvalRepo.save(approval);
    return { success: true, output: { approval_id: saved.id } };
  }

  // Inventory Actions
  private async checkStock(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    const productId = input.product_id;
    const warehouseId = input.warehouse_id;

    const query = this.inventoryRepo
      .createQueryBuilder('it')
      .innerJoin('it.warehouse', 'w')
      .where('w.organization_id = :orgId', { orgId: context.organization_id });

    if (productId) query.andWhere('it.product_id = :productId', { productId });
    if (warehouseId) query.andWhere('it.warehouse_id = :warehouseId', { warehouseId });

    const items = await query.getMany();

    return {
      success: true,
      output: {
        items: items.map((item) => ({
          product_id: item.product_id,
          warehouse_id: item.warehouse_id,
          quantity_available: item.quantity_available,
          quantity_reserved: item.quantity_reserved,
          status: item.status,
        })),
      },
    };
  }

  private async createReplenishment(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    // AI-powered replenishment planning
    return { success: true, output: { replenishment_plan_id: 'generated' } };
  }

  private async adjustInventory(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    const { product_id, warehouse_id, adjustment_quantity, reason } = input;

    const item = await this.inventoryRepo.findOne({
      where: {
        product_id,
        warehouse_id,
        warehouse: { organization_id: context.organization_id },
      },
    });

    if (!item) return { success: false, error: 'Inventory item not found' };
    if (typeof adjustment_quantity !== 'number' || !Number.isFinite(adjustment_quantity)) {
      return { success: false, error: 'adjustment_quantity must be a finite number' };
    }
    if (item.quantity_available + adjustment_quantity < 0) {
      return { success: false, error: 'Inventory adjustment cannot make available stock negative' };
    }

    item.quantity_available += adjustment_quantity;
    item.updated_at = new Date();

    await this.inventoryRepo.save(item);

    return { success: true, output: { new_quantity: item.quantity_available } };
  }

  private async transferStock(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    return { success: true, output: { transfer_id: 'generated' } };
  }

  // Shipment Actions
  private async createShipment(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    if (!input.po_id || !input.carrier || !input.tracking_number) {
      return { success: false, error: 'po_id, carrier, and tracking_number are required' };
    }
    const purchaseOrder = await this.poRepo.findOne({
      where: { id: input.po_id, organization_id: context.organization_id },
    });
    if (!purchaseOrder) return { success: false, error: 'Purchase order not found' };

    const shipment = this.shipmentRepo.create({
      po_id: purchaseOrder.id,
      organization_id: context.organization_id,
      carrier: input.carrier,
      tracking_number: input.tracking_number,
      service_level: input.service_level || 'standard',
      transport_mode: input.transport_mode || 'road',
      status: input.status || 'created',
      estimated_delivery: input.expected_delivery ? new Date(input.expected_delivery) : null,
      origin_country: input.origin_country || 'IN',
      destination_country: input.destination_country || 'IN',
      origin_address: input.origin_address,
      destination_address: typeof input.destination_address === 'string'
        ? input.destination_address
        : input.shipping_address ? JSON.stringify(input.shipping_address) : undefined,
      customs: input.customs,
      container_details: input.container_details,
      freight_details: input.freight_details,
      notes: input.notes,
    });

    const saved = await this.shipmentRepo.save(shipment);
    return { success: true, output: { shipment_id: saved.id } };
  }

  private async trackShipment(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    // Would integrate with carrier APIs
    return { success: true, output: { tracking_info: 'simulated' } };
  }

  private async updateShipmentStatus(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    const shipmentId = input.shipment_id;
    const status = input.status;

    const shipment = await this.shipmentRepo.findOne({
      where: { id: shipmentId, organization_id: context.organization_id },
    });
    if (!shipment) return { success: false, error: 'Shipment not found' };

    shipment.status = status;
    if (status === 'delivered') {
      shipment.actual_delivery = new Date();
    }
    await this.shipmentRepo.save(shipment);

    return { success: true, output: { shipment_id: shipment.id, status } };
  }

  // Supplier Actions
  private async createSupplier(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    const existing = await this.supplierRepo.findOne({ where: { org_id: context.organization_id } });
    if (existing) return { success: false, error: 'A supplier profile already exists for this organization' };

    const rawCapabilities = input.capabilities;
    const capabilities = Array.isArray(rawCapabilities)
      ? {
          manufacturing: rawCapabilities.includes('manufacturing'),
          oem: rawCapabilities.includes('oem'),
          odm: rawCapabilities.includes('odm'),
          trading: rawCapabilities.includes('trading'),
          custom: rawCapabilities.includes('custom'),
        }
      : {
          manufacturing: Boolean(rawCapabilities?.manufacturing),
          oem: Boolean(rawCapabilities?.oem),
          odm: Boolean(rawCapabilities?.odm),
          trading: Boolean(rawCapabilities?.trading),
          custom: Boolean(rawCapabilities?.custom),
        };
    const certifications = (input.certifications ?? []).map((certification: any) =>
      typeof certification === 'string'
        ? { name: certification, number: '', expiry_date: '', verified: false }
        : { name: certification.name ?? '', number: certification.number ?? '', expiry_date: certification.expiry_date ?? '', verified: Boolean(certification.verified) },
    );
    const supplier = this.supplierRepo.create({
      org_id: context.organization_id,
      company_name: input.company_name,
      description: input.description ?? input.address,
      capabilities,
      certifications,
      verification_status: 'pending',
    });

    const saved = await this.supplierRepo.save(supplier);
    return { success: true, output: { supplier_id: saved.id } };
  }

  private async evaluateSupplier(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    // AI-powered supplier evaluation
    return { success: true, output: { evaluation: 'completed' } };
  }

  private async updateSupplierScore(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    const supplierId = input.supplier_id;
    const supplier = await this.supplierRepo.findOne({
      where: { id: supplierId, org_id: context.organization_id },
    });

    if (!supplier) return { success: false, error: 'Supplier not found' };

    if (input.reliability_score !== undefined) supplier.reliability_score = input.reliability_score;
    if (input.delivery_rating !== undefined) supplier.on_time_delivery_rate = input.delivery_rating;
    if (input.quality_rating !== undefined) supplier.quality_score = input.quality_rating;

    await this.supplierRepo.save(supplier);

    return { success: true, output: { supplier_id: supplier.id } };
  }

  // Notification Actions
  private async sendNotification(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    await this.notificationService.sendNotification({
      organization_id: context.organization_id,
      user_ids: input.user_ids,
      type: input.type || 'info',
      title: input.title,
      message: input.message,
      priority: input.priority || 'medium',
      channels: input.channels || ['in_app'],
      metadata: input.metadata,
    });

    return { success: true, output: { sent: true } };
  }

  private async sendEmail(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    await this.notificationService.sendEmail({
      to: input.to,
      subject: input.subject,
      text: input.body ?? input.text,
      template: input.template,
      context: input.template_data,
    });

    return { success: true, output: { sent: true } };
  }

  // AI Actions
  private async aiAnalyze(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    const analysisType = input.analysis_type;
    const data = input.data;

    // Would call AI Assistant module
    return { success: true, output: { analysis: `AI ${analysisType} completed` } };
  }

  private async aiGenerate(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    const prompt = input.prompt;
    const model = input.model;

    // Would call AI Assistant module
    return { success: true, output: { generated: 'AI generated content' } };
  }

  // Data Actions
  private async createRecord(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    // Generic record creation
    return { success: true, output: { record_id: 'created' } };
  }

  private async updateRecord(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    // Generic record update
    return { success: true, output: { updated: true } };
  }

  private async deleteRecord(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    // Generic record deletion
    return { success: true, output: { deleted: true } };
  }

  private async queryData(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    // Generic data query
    return { success: true, output: { results: [] } };
  }

  // Integration Actions
  private async httpRequest(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    // HTTP request to external API
    return { success: true, output: { response: 'simulated' } };
  }

  private async webhookCall(input: Record<string, any>, context: ActionContext): Promise<ActionResult> {
    // Call registered webhook
    return { success: true, output: { called: true } };
  }
}
