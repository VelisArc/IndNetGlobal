import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, ILike, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { RetailChannel, ChannelType } from '../entities/retail-commerce.entity';
import { RetailCustomer, OrderStatus, PaymentStatus, FulfillmentStatus, ReturnStatus, LoyaltyTier, PromotionType } from '../entities/retail-commerce.entity';
import { RetailOrder } from '../entities/retail-commerce.entity';
import { RetailOrderItem } from '../entities/retail-commerce.entity';
import { RetailPayment } from '../entities/retail-commerce.entity';
import { RetailFulfillment } from '../entities/retail-commerce.entity';
import { RetailReturn } from '../entities/retail-commerce.entity';
import { RetailPromotion } from '../entities/retail-commerce.entity';
import { RetailInventory } from '../entities/retail-commerce.entity';
import { RetailAnalyticsEvent } from '../entities/retail-commerce.entity';
import { RetailLoyaltyTransaction } from '../entities/retail-commerce.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { CreateChannelDto, CreateCustomerDto, CreateOrderDto, CreateOrderItemDto, RecordPaymentDto, CreateFulfillmentDto, CreateReturnDto, CreatePromotionDto, UpdateInventoryDto, TrackAnalyticsEventDto, EarnLoyaltyPointsDto, RedeemLoyaltyPointsDto } from '../dto/create-retail-commerce.dto';

@Injectable()
export class RetailCommerceService {
  constructor(
    @InjectRepository(RetailChannel)
    private readonly channelRepository: Repository<RetailChannel>,
    @InjectRepository(RetailCustomer)
    private readonly customerRepository: Repository<RetailCustomer>,
    @InjectRepository(RetailOrder)
    private readonly orderRepository: Repository<RetailOrder>,
    @InjectRepository(RetailOrderItem)
    private readonly orderItemRepository: Repository<RetailOrderItem>,
    @InjectRepository(RetailPayment)
    private readonly paymentRepository: Repository<RetailPayment>,
    @InjectRepository(RetailFulfillment)
    private readonly fulfillmentRepository: Repository<RetailFulfillment>,
    @InjectRepository(RetailReturn)
    private readonly returnRepository: Repository<RetailReturn>,
    @InjectRepository(RetailPromotion)
    private readonly promotionRepository: Repository<RetailPromotion>,
    @InjectRepository(RetailInventory)
    private readonly inventoryRepository: Repository<RetailInventory>,
    @InjectRepository(RetailAnalyticsEvent)
    private readonly analyticsRepository: Repository<RetailAnalyticsEvent>,
    @InjectRepository(RetailLoyaltyTransaction)
    private readonly loyaltyTransactionRepository: Repository<RetailLoyaltyTransaction>,
  ) {}

  // ==================== Channels ====================

  async createChannel(
    organizationId: string,
    createChannelDto: CreateChannelDto,
  ): Promise<RetailChannel> {
    const channel = this.channelRepository.create({
      ...createChannelDto,
      organizationId,
      status: 'active',
    });
    return this.channelRepository.save(channel);
  }

  async findChannels(
    organizationId: string,
    filters: { channelType?: ChannelType; status?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: RetailChannel[]; total: number }> {
    const query = this.channelRepository
      .createQueryBuilder('channel')
      .where('channel.organizationId = :organizationId', { organizationId });

    if (filters.channelType) {
      query.andWhere('channel.channelType = :channelType', { channelType: filters.channelType });
    }
    if (filters.status) {
      query.andWhere('channel.status = :status', { status: filters.status });
    }

    query.orderBy('channel.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findChannelById(organizationId: string, channelId: string): Promise<RetailChannel> {
    const channel = await this.channelRepository.findOne({
      where: { id: channelId, organizationId },
    });
    if (!channel) throw new NotFoundException('Channel not found');
    return channel;
  }

  // ==================== Customers ====================

  async createCustomer(
    organizationId: string,
    createCustomerDto: CreateCustomerDto,
  ): Promise<RetailCustomer> {
    // Check for existing customer
    if (createCustomerDto.email) {
      const existing = await this.customerRepository.findOne({
        where: { organizationId, email: createCustomerDto.email },
      });
      if (existing) throw new ConflictException('Customer with this email already exists');
    }

    const customerNumber = await this.generateCustomerNumber(organizationId);

    const customer = this.customerRepository.create({
      ...createCustomerDto,
      organizationId,
      customerNumber,
      loyaltyTier: LoyaltyTier.BRONZE,
      loyaltyPoints: 0,
    });
    return this.customerRepository.save(customer);
  }

  private async generateCustomerNumber(organizationId: string): Promise<string> {
    const count = await this.customerRepository.count({ where: { organizationId } });
    return `CUST-${String(count + 1).padStart(8, '0')}`;
  }

  async findCustomers(
    organizationId: string,
    filters: { email?: string; phone?: string; loyaltyTier?: LoyaltyTier; status?: string; search?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: RetailCustomer[]; total: number }> {
    const query = this.customerRepository
      .createQueryBuilder('customer')
      .where('customer.organizationId = :organizationId', { organizationId });

    if (filters.email) {
      query.andWhere('customer.email = :email', { email: filters.email });
    }
    if (filters.phone) {
      query.andWhere('customer.phone = :phone', { phone: filters.phone });
    }
    if (filters.loyaltyTier) {
      query.andWhere('customer.loyaltyTier = :loyaltyTier', { loyaltyTier: filters.loyaltyTier });
    }
    if (filters.status) {
      query.andWhere('customer.status = :status', { status: filters.status });
    }
    if (filters.search) {
      query.andWhere(
        '(customer.firstName ILIKE :search OR customer.lastName ILIKE :search OR customer.email ILIKE :search OR customer.customerNumber ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    query.orderBy('customer.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findCustomerById(organizationId: string, customerId: string): Promise<RetailCustomer> {
    const customer = await this.customerRepository.findOne({
      where: { id: customerId, organizationId },
      relations: ['orders', 'orders.items', 'loyaltyTransactions'],
    });
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }

  async updateCustomerLoyalty(
    customerId: string,
    lifetimeValue?: number,
    totalOrders?: number,
    totalSpent?: number,
  ): Promise<RetailCustomer> {
    const customer = await this.customerRepository.findOne({ where: { id: customerId } });
    if (!customer) throw new NotFoundException('Customer not found');

    if (lifetimeValue !== undefined) customer.lifetimeValue = lifetimeValue;
    if (totalOrders !== undefined) customer.totalOrders = totalOrders;
    if (totalSpent !== undefined) customer.totalSpent = totalSpent;

    // Update tier based on lifetime value
    if (customer.lifetimeValue >= 10000) customer.loyaltyTier = LoyaltyTier.DIAMOND;
    else if (customer.lifetimeValue >= 5000) customer.loyaltyTier = LoyaltyTier.PLATINUM;
    else if (customer.lifetimeValue >= 2000) customer.loyaltyTier = LoyaltyTier.GOLD;
    else if (customer.lifetimeValue >= 500) customer.loyaltyTier = LoyaltyTier.SILVER;
    else customer.loyaltyTier = LoyaltyTier.BRONZE;

    customer.lastOrderAt = new Date();
    return this.customerRepository.save(customer);
  }

  // ==================== Orders ====================

  async createOrder(
    organizationId: string,
    createOrderDto: CreateOrderDto,
  ): Promise<RetailOrder> {
    const orderNumber = await this.generateOrderNumber(organizationId);

    // Calculate totals
    let subtotal = 0;
    const items = createOrderDto.items || [];

    // Get product prices (in real implementation, would fetch from catalog)
    for (const item of items) {
      // Assume unitPrice is provided or would be fetched
      subtotal += (item.unitPrice || 0) * (item.quantity || 1);
    }

    const order = this.orderRepository.create({
      ...createOrderDto,
      organizationId,
      orderNumber,
      status: OrderStatus.PENDING,
      paymentStatus: PaymentStatus.PENDING,
      fulfillmentStatus: FulfillmentStatus.PENDING,
      subtotal,
      total: subtotal + (createOrderDto.taxAmount || 0) + (createOrderDto.shippingAmount || 0) - (createOrderDto.discountAmount || 0),
    });

    const savedOrder = await this.orderRepository.save(order);

    // Create order items
    for (const itemDto of items) {
      const orderItem = this.orderItemRepository.create({
        ...itemDto,
        orderId: savedOrder.id,
        total: (itemDto.unitPrice || 0) * (itemDto.quantity || 1),
      });
      await this.orderItemRepository.save(orderItem);
    }

    return savedOrder;
  }

  private async generateOrderNumber(organizationId: string): Promise<string> {
    const count = await this.orderRepository.count({ where: { organizationId } });
    return `ORD-${new Date().getFullYear()}-${String(count + 1).padStart(8, '0')}`;
  }

  async findOrders(
    organizationId: string,
    filters: {
      status?: OrderStatus;
      paymentStatus?: PaymentStatus;
      customerId?: string;
      channelId?: string;
      startDate?: Date;
      endDate?: Date;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: RetailOrder[]; total: number }> {
    const query = this.orderRepository
      .createQueryBuilder('order')
      .where('order.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('order.channel', 'channel')
      .leftJoinAndSelect('order.items', 'items')
      .leftJoinAndSelect('order.payments', 'payments');

    if (filters.status) {
      query.andWhere('order.status = :status', { status: filters.status });
    }
    if (filters.paymentStatus) {
      query.andWhere('order.paymentStatus = :paymentStatus', { paymentStatus: filters.paymentStatus });
    }
    if (filters.customerId) {
      query.andWhere('order.customerId = :customerId', { customerId: filters.customerId });
    }
    if (filters.channelId) {
      query.andWhere('order.channelId = :channelId', { channelId: filters.channelId });
    }
    if (filters.startDate) {
      query.andWhere('order.createdAt >= :startDate', { startDate: filters.startDate });
    }
    if (filters.endDate) {
      query.andWhere('order.createdAt <= :endDate', { endDate: filters.endDate });
    }
    if (filters.search) {
      query.andWhere(
        '(order.orderNumber ILIKE :search OR customer.firstName ILIKE :search OR customer.lastName ILIKE :search OR customer.email ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    query.orderBy('order.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findOrderById(organizationId: string, orderId: string): Promise<RetailOrder> {
    const order = await this.orderRepository.findOne({
      where: { id: orderId, organizationId },
      relations: ['customer', 'channel', 'items', 'payments', 'fulfillments', 'returns'],
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async updateOrderStatus(
    organizationId: string,
    orderId: string,
    status: OrderStatus,
  ): Promise<RetailOrder> {
    const order = await this.findOrderById(organizationId, orderId);
    order.status = status;
    return this.orderRepository.save(order);
  }

  async updateFulfillmentStatus(
    organizationId: string,
    orderId: string,
    status: FulfillmentStatus,
  ): Promise<RetailOrder> {
    const order = await this.findOrderById(organizationId, orderId);
    order.fulfillmentStatus = status;
    return this.orderRepository.save(order);
  }

  // ==================== Payments ====================

  async recordPayment(
    organizationId: string,
    recordPaymentDto: RecordPaymentDto,
  ): Promise<RetailPayment> {
    const order = await this.findOrderById(organizationId, recordPaymentDto.orderId);

    const transactionId = `TXN-${Date.now()}-${Math.random().toString(36).substr(2, 8).toUpperCase()}`;

    const payment = this.paymentRepository.create({
      ...recordPaymentDto,
      transactionId,
      status: PaymentStatus.PENDING,
      processedAt: new Date(),
    });

    const savedPayment = await this.paymentRepository.save(payment);

    // Update order payment status if fully paid
    const totalPaid = await this.paymentRepository
      .createQueryBuilder('payment')
      .where('payment.orderId = :orderId', { orderId: recordPaymentDto.orderId })
      .andWhere('payment.status = :status', { status: PaymentStatus.CAPTURED })
      .select('COALESCE(SUM(payment.amount), 0)', 'total')
      .getRawOne();

    if (parseFloat(totalPaid.total) >= order.total) {
      order.paymentStatus = PaymentStatus.CAPTURED;
      await this.orderRepository.save(order);
    }

    return savedPayment;
  }

  async findPayments(orderId: string): Promise<RetailPayment[]> {
    return this.paymentRepository.find({
      where: { orderId },
      order: { createdAt: 'DESC' },
    });
  }

  // ==================== Fulfillments ====================

  async createFulfillment(
    organizationId: string,
    createFulfillmentDto: CreateFulfillmentDto,
  ): Promise<RetailFulfillment> {
    const order = await this.findOrderById(organizationId, createFulfillmentDto.orderId);

    const fulfillment = this.fulfillmentRepository.create({
      ...createFulfillmentDto,
      status: FulfillmentStatus.SHIPPED,
      shippedAt: new Date(),
    });

    const savedFulfillment = await this.fulfillmentRepository.save(fulfillment);

    // Update order fulfillment status
    const allItemsFulfilled = await this.checkAllItemsFulfilled(createFulfillmentDto.orderId);
    order.fulfillmentStatus = allItemsFulfilled ? FulfillmentStatus.DELIVERED : FulfillmentStatus.SHIPPED;
    await this.orderRepository.save(order);

    return savedFulfillment;
  }

  private async checkAllItemsFulfilled(orderId: string): Promise<boolean> {
    const result = await this.orderItemRepository
      .createQueryBuilder('item')
      .where('item.orderId = :orderId', { orderId })
      .andWhere('item.quantityFulfilled < item.quantity')
      .getCount();

    return result === 0;
  }

  // ==================== Returns ====================

  async createReturn(
    organizationId: string,
    createReturnDto: CreateReturnDto,
  ): Promise<RetailReturn> {
    const order = await this.findOrderById(organizationId, createReturnDto.orderId);

    const returnCount = await this.returnRepository.count({ where: { organizationId } });
    const returnNumber = `RET-${new Date().getFullYear()}-${String(returnCount + 1).padStart(8, '0')}`;

    const returnOrder = this.returnRepository.create({
      ...createReturnDto,
      organizationId,
      returnNumber,
      status: ReturnStatus.REQUESTED,
    });

    return this.returnRepository.save(returnOrder);
  }

  async findReturns(
    organizationId: string,
    filters: { status?: ReturnStatus; orderId?: string; customerId?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: RetailReturn[]; total: number }> {
    const query = this.returnRepository
      .createQueryBuilder('returnOrder')
      .where('returnOrder.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('returnOrder.order', 'order')
      .leftJoinAndSelect('returnOrder.customer', 'customer');

    if (filters.status) {
      query.andWhere('returnOrder.status = :status', { status: filters.status });
    }
    if (filters.orderId) {
      query.andWhere('returnOrder.orderId = :orderId', { orderId: filters.orderId });
    }
    if (filters.customerId) {
      query.andWhere('returnOrder.customerId = :customerId', { customerId: filters.customerId });
    }

    query.orderBy('returnOrder.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async approveReturn(
    organizationId: string,
    returnId: string,
  ): Promise<RetailReturn> {
    const returnOrder = await this.returnRepository.findOne({
      where: { id: returnId, organizationId },
    });
    if (!returnOrder) throw new NotFoundException('Return not found');

    returnOrder.status = ReturnStatus.APPROVED;
    returnOrder.approvedAt = new Date();
    return this.returnRepository.save(returnOrder);
  }

  async processReturn(
    organizationId: string,
    returnId: string,
    refundAmount?: number,
  ): Promise<RetailReturn> {
    const returnOrder = await this.returnRepository.findOne({
      where: { id: returnId, organizationId },
    });
    if (!returnOrder) throw new NotFoundException('Return not found');

    returnOrder.status = ReturnStatus.PROCESSED;
    returnOrder.processedAt = new Date();
    if (refundAmount !== undefined) returnOrder.refundAmount = refundAmount;
    return this.returnRepository.save(returnOrder);
  }

  // ==================== Promotions ====================

  async createPromotion(
    organizationId: string,
    createPromotionDto: CreatePromotionDto,
  ): Promise<RetailPromotion> {
    const promotion = this.promotionRepository.create({
      ...createPromotionDto,
      organizationId,
      status: 'scheduled',
    });
    return this.promotionRepository.save(promotion);
  }

  async findPromotions(
    organizationId: string,
    filters: { status?: string; promotionType?: PromotionType; activeOnly?: boolean; page?: number; limit?: number } = {},
  ): Promise<{ data: RetailPromotion[]; total: number }> {
    const query = this.promotionRepository
      .createQueryBuilder('promotion')
      .where('promotion.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('promotion.status = :status', { status: filters.status });
    }
    if (filters.promotionType) {
      query.andWhere('promotion.promotionType = :promotionType', { promotionType: filters.promotionType });
    }
    if (filters.activeOnly) {
      query.andWhere('promotion.status = :status', { status: 'active' })
        .andWhere('promotion.startDate <= :now', { now: new Date() })
        .andWhere('(promotion.endDate IS NULL OR promotion.endDate >= :now)', { now: new Date() });
    }

    query.orderBy('promotion.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async validatePromotionCode(
    organizationId: string,
    code: string,
    cartTotal: number,
    productIds?: string[],
    customerId?: string,
  ): Promise<{ valid: boolean; discountAmount: number; promotion?: RetailPromotion; error?: string }> {
    const promotion = await this.promotionRepository.findOne({
      where: { organizationId, code, status: 'active' },
    });

    if (!promotion) {
      return { valid: false, discountAmount: 0, error: 'Promotion code not found or inactive' };
    }

    // Check date range
    const now = new Date();
    if (promotion.startDate && promotion.startDate > now) {
      return { valid: false, discountAmount: 0, error: 'Promotion has not started' };
    }
    if (promotion.endDate && promotion.endDate < now) {
      return { valid: false, discountAmount: 0, error: 'Promotion has expired' };
    }

    // Check usage limit
    if (promotion.usageLimit && promotion.usageCount >= promotion.usageLimit) {
      return { valid: false, discountAmount: 0, error: 'Promotion usage limit reached' };
    }

    // Calculate discount based on promotion type
    let discountAmount = 0;
    const config = promotion.configuration || {};

    switch (promotion.promotionType) {
      case PromotionType.PERCENTAGE_OFF:
        discountAmount = cartTotal * ((config.percentage || 0) / 100);
        break;
      case PromotionType.FIXED_AMOUNT_OFF:
        discountAmount = Math.min(config.amount || 0, cartTotal);
        break;
      case PromotionType.BUY_X_GET_Y:
        // Complex logic would go here
        discountAmount = 0; // Placeholder
        break;
      case PromotionType.FREE_SHIPPING:
        discountAmount = config.maxShippingAmount || 0;
        break;
      default:
        discountAmount = 0;
    }

    return { valid: true, discountAmount, promotion };
  }

  async applyPromotion(
    organizationId: string,
    promotionId: string,
    discountAmount: number,
  ): Promise<RetailPromotion> {
    const promotion = await this.promotionRepository.findOne({ where: { id: promotionId, organizationId } });
    if (!promotion) throw new NotFoundException('Promotion not found');

    promotion.usageCount += 1;
    return this.promotionRepository.save(promotion);
  }

  // ==================== Inventory ====================

  async updateInventory(
    organizationId: string,
    updateInventoryDto: UpdateInventoryDto,
  ): Promise<RetailInventory> {
    let inventory = await this.inventoryRepository.findOne({
      where: {
        organizationId,
        productId: updateInventoryDto.productId,
        locationId: updateInventoryDto.locationId,
      },
    });

    if (!inventory) {
      inventory = this.inventoryRepository.create({
        ...updateInventoryDto,
        organizationId,
      });
    } else {
      if (updateInventoryDto.quantityOnHand !== undefined) inventory.quantityOnHand = updateInventoryDto.quantityOnHand;
      if (updateInventoryDto.quantityReserved !== undefined) inventory.quantityReserved = updateInventoryDto.quantityReserved;
      if (updateInventoryDto.quantityOnOrder !== undefined) inventory.quantityOnOrder = updateInventoryDto.quantityOnOrder;
    }

    inventory.quantityAvailable = inventory.quantityOnHand - inventory.quantityReserved;
    return this.inventoryRepository.save(inventory);
  }

  async checkInventoryAvailability(
    organizationId: string,
    productId: string,
    quantity: number,
    locationId?: string,
  ): Promise<{ available: boolean; currentStock: number; availableStock: number }> {
    const query = this.inventoryRepository
      .createQueryBuilder('inventory')
      .where('inventory.organizationId = :organizationId', { organizationId })
      .andWhere('inventory.productId = :productId', { productId });

    if (locationId) {
      query.andWhere('inventory.locationId = :locationId', { locationId });
    }

    const inventories = await query.getMany();
    const currentStock = inventories.reduce((sum, inv) => sum + Number(inv.quantityOnHand), 0);
    const availableStock = inventories.reduce((sum, inv) => sum + Number(inv.quantityAvailable), 0);

    return {
      available: availableStock >= quantity,
      currentStock,
      availableStock,
    };
  }

  async findInventory(
    organizationId: string,
    filters: { productId?: string; locationId?: string; lowStock?: boolean; page?: number; limit?: number } = {},
  ): Promise<{ data: RetailInventory[]; total: number }> {
    const query = this.inventoryRepository
      .createQueryBuilder('inventory')
      .where('inventory.organizationId = :organizationId', { organizationId });

    if (filters.productId) {
      query.andWhere('inventory.productId = :productId', { productId: filters.productId });
    }
    if (filters.locationId) {
      query.andWhere('inventory.locationId = :locationId', { locationId: filters.locationId });
    }
    if (filters.lowStock) {
      query.andWhere('inventory.quantityAvailable <= inventory.reorderPoint');
    }

    query.orderBy('inventory.productId', 'ASC');

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  // ==================== Analytics ====================

  async trackAnalyticsEvent(
    organizationId: string,
    trackAnalyticsEventDto: TrackAnalyticsEventDto,
  ): Promise<RetailAnalyticsEvent> {
    const event = this.analyticsRepository.create({
      ...trackAnalyticsEventDto,
      organizationId,
      timestamp: new Date(),
    });
    return this.analyticsRepository.save(event);
  }

  async findAnalyticsEvents(
    organizationId: string,
    filters: {
      eventType?: string;
      customerId?: string;
      sessionId?: string;
      startDate?: Date;
      endDate?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: RetailAnalyticsEvent[]; total: number }> {
    const query = this.analyticsRepository
      .createQueryBuilder('event')
      .where('event.organizationId = :organizationId', { organizationId });

    if (filters.eventType) {
      query.andWhere('event.eventType = :eventType', { eventType: filters.eventType });
    }
    if (filters.customerId) {
      query.andWhere('event.customerId = :customerId', { customerId: filters.customerId });
    }
    if (filters.sessionId) {
      query.andWhere('event.sessionId = :sessionId', { sessionId: filters.sessionId });
    }
    if (filters.startDate) {
      query.andWhere('event.timestamp >= :startDate', { startDate: filters.startDate });
    }
    if (filters.endDate) {
      query.andWhere('event.timestamp <= :endDate', { endDate: filters.endDate });
    }

    query.orderBy('event.timestamp', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 100;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async getSalesAnalytics(
    organizationId: string,
    startDate: Date,
    endDate: Date,
    channelId?: string,
  ): Promise<any> {
    const query = this.orderRepository
      .createQueryBuilder('order')
      .where('order.organizationId = :organizationId', { organizationId })
      .andWhere('order.status = :status', { status: OrderStatus.COMPLETED })
      .andWhere('order.createdAt >= :startDate', { startDate })
      .andWhere('order.createdAt <= :endDate', { endDate });

    if (channelId) {
      query.andWhere('order.channelId = :channelId', { channelId });
    }

    const orders = await query.getMany();

    const totalRevenue = orders.reduce((sum, o) => sum + Number(o.total), 0);
    const totalOrders = orders.length;
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

    // Group by channel
    const byChannel = orders.reduce((acc, o) => {
      if (!acc[o.channelId]) acc[o.channelId] = { revenue: 0, orders: 0 };
      acc[o.channelId].revenue += Number(o.total);
      acc[o.channelId].orders += 1;
      return acc;
    }, {} as Record<string, any>);

    return {
      totalRevenue,
      totalOrders,
      avgOrderValue,
      byChannel,
      startDate,
      endDate,
    };
  }

  // ==================== Loyalty ====================

  async earnLoyaltyPoints(
    organizationId: string,
    earnLoyaltyPointsDto: EarnLoyaltyPointsDto,
  ): Promise<RetailLoyaltyTransaction> {
    const customer = await this.customerRepository.findOne({
      where: { id: earnLoyaltyPointsDto.customerId, organizationId },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    const points = Math.floor(earnLoyaltyPointsDto.amount * 1); // 1 point per 1 currency unit

    const transaction = this.loyaltyTransactionRepository.create({
      customerId: earnLoyaltyPointsDto.customerId,
      type: 'earned',
      points,
      monetaryValue: earnLoyaltyPointsDto.amount,
      description: earnLoyaltyPointsDto.description || 'Points earned from purchase',
      orderId: earnLoyaltyPointsDto.orderId,
    });

    customer.loyaltyPoints += points;
    await this.customerRepository.save(customer);

    return this.loyaltyTransactionRepository.save(transaction);
  }

  async redeemLoyaltyPoints(
    organizationId: string,
    redeemLoyaltyPointsDto: RedeemLoyaltyPointsDto,
  ): Promise<RetailLoyaltyTransaction> {
    const customer = await this.customerRepository.findOne({
      where: { id: redeemLoyaltyPointsDto.customerId, organizationId },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    if (customer.loyaltyPoints < redeemLoyaltyPointsDto.points) {
      throw new BadRequestException('Insufficient loyalty points');
    }

    const redemptionValue = redeemLoyaltyPointsDto.points / 100; // 100 points = 1 currency unit

    const transaction = this.loyaltyTransactionRepository.create({
      customerId: redeemLoyaltyPointsDto.customerId,
      type: 'redeemed',
      points: -redeemLoyaltyPointsDto.points,
      monetaryValue: redemptionValue,
      description: redeemLoyaltyPointsDto.description || 'Points redeemed',
      orderId: redeemLoyaltyPointsDto.orderId,
    });

    customer.loyaltyPoints -= redeemLoyaltyPointsDto.points;
    await this.customerRepository.save(customer);

    return this.loyaltyTransactionRepository.save(transaction);
  }
}