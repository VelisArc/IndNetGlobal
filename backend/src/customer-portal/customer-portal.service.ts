import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CustomerPortalEntity, CustomerPortalStatus, CustomerPortalTier } from './entities/customer-portal.entity';
import { CustomerPortalSettingsEntity } from './entities/customer-portal-settings.entity';
import { CustomerPortalAccessLogEntity, CustomerPortalAccessType } from './entities/customer-portal-access-log.entity';
import {
  CustomerPortalNotificationEntity,
  CustomerPortalNotificationType,
  CustomerPortalNotificationChannel,
  CustomerPortalNotificationStatus,
} from './entities/customer-portal-notification.entity';
import { AuditService } from '../audit/audit.service';

export interface CreateCustomerDto {
  name: string;
  email: string;
  phone?: string;
  company: string;
  address?: string;
  gstin?: string;
  pan?: string;
  credit_limit?: number;
  tier?: CustomerPortalTier;
  preferences?: Partial<CustomerPortalEntity['preferences']>;
}

export interface UpdateCustomerDto {
  name?: string;
  phone?: string;
  company?: string;
  address?: string;
  gstin?: string;
  pan?: string;
  credit_limit?: number;
  tier?: CustomerPortalTier;
  preferences?: Partial<CustomerPortalEntity['preferences']>;
}

export interface CustomerPortalStats {
  total_customers: number;
  active_customers: number;
  pending_approvals: number;
  suspended_customers: number;
  total_revenue: number;
  avg_order_value: number;
  total_credit_limit: number;
  total_credit_used: number;
  avg_credit_utilization: number;
}

export interface ListCustomersQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  tier?: string;
  sort_by?: string;
  sort_order?: 'ASC' | 'DESC';
}

@Injectable()
export class CustomerPortalService {
  constructor(
    @InjectRepository(CustomerPortalEntity)
    private customerRepo: Repository<CustomerPortalEntity>,
    @InjectRepository(CustomerPortalSettingsEntity)
    private settingsRepo: Repository<CustomerPortalSettingsEntity>,
    @InjectRepository(CustomerPortalAccessLogEntity)
    private accessLogRepo: Repository<CustomerPortalAccessLogEntity>,
    @InjectRepository(CustomerPortalNotificationEntity)
    private notificationRepo: Repository<CustomerPortalNotificationEntity>,
    private auditService: AuditService,
    private eventEmitter: EventEmitter2,
  ) {}

  async getSettings(organizationId: string): Promise<CustomerPortalSettingsEntity> {
    let settings = await this.settingsRepo.findOne({ where: { organization_id: organizationId } });
    if (!settings) {
      settings = this.settingsRepo.create({ organization_id: organizationId });
      await this.settingsRepo.save(settings);
    }
    return settings;
  }

  async updateSettings(
    organizationId: string,
    data: Partial<CustomerPortalSettingsEntity>,
    userId: string,
  ): Promise<CustomerPortalSettingsEntity> {
    const settings = await this.getSettings(organizationId);
    Object.assign(settings, data);
    await this.settingsRepo.save(settings);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'customer_portal.settings.updated',
      resource_type: 'customer_portal_settings',
      resource_id: settings.id,
      metadata: { changes: data },
    });

    return settings;
  }

  async createCustomer(
    organizationId: string,
    dto: CreateCustomerDto,
    userId: string,
  ): Promise<CustomerPortalEntity> {
    const settings = await this.getSettings(organizationId);

    const existing = await this.customerRepo.findOne({
      where: { organization_id: organizationId, email: dto.email },
    });
    if (existing) {
      throw new BadRequestException('Customer with this email already exists');
    }

    const customer = this.customerRepo.create({
      organization_id: organizationId,
      ...dto,
      credit_limit: dto.credit_limit ?? settings.default_credit_limit,
      status: settings.require_approval ? CustomerPortalStatus.PENDING : CustomerPortalStatus.ACTIVE,
      preferences: {
        email_notifications: true,
        sms_notifications: false,
        order_updates: true,
        invoice_notifications: true,
        marketing_emails: false,
        language: 'en',
        timezone: 'Asia/Kolkata',
        ...dto.preferences,
      },
    });

    await this.customerRepo.save(customer);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'customer_portal.customer.created',
      resource_type: 'customer_portal_customer',
      resource_id: customer.id,
      metadata: { email: customer.email, company: customer.company },
    });

    if (settings.require_approval) {
      await this.sendNotification({
        organizationId,
        customer_id: customer.id,
        type: CustomerPortalNotificationType.WELCOME,
        channel: CustomerPortalNotificationChannel.EMAIL,
        subject: 'Welcome to Customer Portal - Pending Approval',
        message: `Your account for ${customer.company} has been created and is pending approval.`,
      });
    } else {
      await this.sendNotification({
        organizationId,
        customer_id: customer.id,
        type: CustomerPortalNotificationType.ACCOUNT_APPROVED,
        channel: CustomerPortalNotificationChannel.EMAIL,
        subject: 'Welcome to Customer Portal - Account Approved',
        message: `Your account for ${customer.company} has been approved. You can now access the portal.`,
      });
    }

    this.eventEmitter.emit('customer_portal.customer.created', {
      organizationId,
      customer,
      userId,
    });

    return customer;
  }

  async getCustomers(
    organizationId: string,
    query: ListCustomersQuery,
  ): Promise<{ data: CustomerPortalEntity[]; meta: { total: number; total_pages: number; page: number; limit: number } }> {
    const {
      page = 1,
      limit = 20,
      search,
      status,
      tier,
      sort_by = 'created_at',
      sort_order = 'DESC',
    } = query;

    const qb = this.customerRepo
      .createQueryBuilder('customer')
      .where('customer.organization_id = :organizationId', { organizationId });

    if (search) {
      qb.andWhere(
        '(customer.name ILIKE :search OR customer.email ILIKE :search OR customer.company ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    if (status && status !== 'all') {
      qb.andWhere('customer.status = :status', { status });
    }

    if (tier) {
      qb.andWhere('customer.tier = :tier', { tier });
    }

    const allowedSortFields = ['name', 'email', 'company', 'status', 'tier', 'total_orders', 'total_spent', 'created_at', 'last_login'];
    const sortField = allowedSortFields.includes(sort_by) ? sort_by : 'created_at';
    qb.orderBy(`customer.${sortField}`, sort_order);

    const total = await qb.getCount();
    const data = await qb.skip((page - 1) * limit).take(limit).getMany();

    return {
      data,
      meta: {
        total,
        total_pages: Math.ceil(total / limit),
        page,
        limit,
      },
    };
  }

  async getCustomer(organizationId: string, customerId: string): Promise<CustomerPortalEntity> {
    const customer = await this.customerRepo.findOne({
      where: { id: customerId, organization_id: organizationId },
      relations: ['access_logs', 'notifications'],
    });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    return customer;
  }

  async updateCustomer(
    organizationId: string,
    customerId: string,
    dto: UpdateCustomerDto,
    userId: string,
  ): Promise<CustomerPortalEntity> {
    const customer = await this.getCustomer(organizationId, customerId);
    const oldData = { ...customer };

    Object.assign(customer, dto);
    await this.customerRepo.save(customer);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'customer_portal.customer.updated',
      resource_type: 'customer_portal_customer',
      resource_id: customer.id,
      metadata: { old: oldData, new: customer },
    });

    return customer;
  }

  async approveCustomer(
    organizationId: string,
    customerId: string,
    userId: string,
  ): Promise<CustomerPortalEntity> {
    const customer = await this.getCustomer(organizationId, customerId);

    if (customer.status !== CustomerPortalStatus.PENDING) {
      throw new BadRequestException('Only pending customers can be approved');
    }

    customer.status = CustomerPortalStatus.ACTIVE;
    customer.approved_at = new Date();
    customer.approved_by = userId;
    await this.customerRepo.save(customer);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'customer_portal.customer.approved',
      resource_type: 'customer_portal_customer',
      resource_id: customer.id,
    });

    await this.sendNotification({
      organizationId,
      customer_id: customer.id,
      type: CustomerPortalNotificationType.ACCOUNT_APPROVED,
      channel: CustomerPortalNotificationChannel.EMAIL,
      subject: 'Your Customer Portal Account Has Been Approved',
      message: `Your account for ${customer.company} has been approved. You can now log in and place orders.`,
    });

    this.eventEmitter.emit('customer_portal.customer.approved', {
      organizationId,
      customer,
      userId,
    });

    return customer;
  }

  async rejectCustomer(
    organizationId: string,
    customerId: string,
    userId: string,
    reason: string,
  ): Promise<CustomerPortalEntity> {
    const customer = await this.getCustomer(organizationId, customerId);

    if (customer.status !== CustomerPortalStatus.PENDING) {
      throw new BadRequestException('Only pending customers can be rejected');
    }

    customer.status = CustomerPortalStatus.REJECTED;
    await this.customerRepo.save(customer);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'customer_portal.customer.rejected',
      resource_type: 'customer_portal_customer',
      resource_id: customer.id,
      metadata: { reason },
    });

    await this.sendNotification({
      organizationId,
      customer_id: customer.id,
      type: CustomerPortalNotificationType.ACCOUNT_REJECTED,
      channel: CustomerPortalNotificationChannel.EMAIL,
      subject: 'Customer Portal Account Application Update',
      message: `Your account application for ${customer.company} was not approved. Reason: ${reason}`,
    });

    return customer;
  }

  async suspendCustomer(
    organizationId: string,
    customerId: string,
    userId: string,
    reason: string,
  ): Promise<CustomerPortalEntity> {
    const customer = await this.getCustomer(organizationId, customerId);

    if (customer.status === CustomerPortalStatus.SUSPENDED) {
      throw new BadRequestException('Customer is already suspended');
    }

    customer.status = CustomerPortalStatus.SUSPENDED;
    customer.suspended_at = new Date();
    customer.suspended_by = userId;
    customer.suspension_reason = reason;
    await this.customerRepo.save(customer);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'customer_portal.customer.suspended',
      resource_type: 'customer_portal_customer',
      resource_id: customer.id,
      metadata: { reason },
    });

    await this.sendNotification({
      organizationId,
      customer_id: customer.id,
      type: CustomerPortalNotificationType.ACCOUNT_SUSPENDED,
      channel: CustomerPortalNotificationChannel.EMAIL,
      subject: 'Customer Portal Account Suspended',
      message: `Your account for ${customer.company} has been suspended. Reason: ${reason}`,
    });

    this.eventEmitter.emit('customer_portal.customer.suspended', {
      organizationId,
      customer,
      userId,
      reason,
    });

    return customer;
  }

  async reactivateCustomer(
    organizationId: string,
    customerId: string,
    userId: string,
  ): Promise<CustomerPortalEntity> {
    const customer = await this.getCustomer(organizationId, customerId);

    if (customer.status !== CustomerPortalStatus.SUSPENDED) {
      throw new BadRequestException('Only suspended customers can be reactivated');
    }

    customer.status = CustomerPortalStatus.ACTIVE;
    customer.suspended_at = null;
    customer.suspended_by = null;
    customer.suspension_reason = null;
    await this.customerRepo.save(customer);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'customer_portal.customer.reactivated',
      resource_type: 'customer_portal_customer',
      resource_id: customer.id,
    });

    await this.sendNotification({
      organizationId,
      customer_id: customer.id,
      type: CustomerPortalNotificationType.ACCOUNT_APPROVED,
      channel: CustomerPortalNotificationChannel.EMAIL,
      subject: 'Customer Portal Account Reactivated',
      message: `Your account for ${customer.company} has been reactivated. You can now access the portal.`,
    });

    return customer;
  }

  async updateCreditLimit(
    organizationId: string,
    customerId: string,
    creditLimit: number,
    userId: string,
  ): Promise<CustomerPortalEntity> {
    const customer = await this.getCustomer(organizationId, customerId);

    if (creditLimit < 0) {
      throw new BadRequestException('Credit limit cannot be negative');
    }

    if (creditLimit < customer.credit_used) {
      throw new BadRequestException('Credit limit cannot be less than credit used');
    }

    const oldLimit = customer.credit_limit;
    customer.credit_limit = creditLimit;
    await this.customerRepo.save(customer);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'customer_portal.customer.credit_limit_updated',
      resource_type: 'customer_portal_customer',
      resource_id: customer.id,
      metadata: { old_limit: oldLimit, new_limit: creditLimit },
    });

    if (customer.credit_utilization_percent > 80) {
      await this.sendNotification({
        organizationId,
        customer_id: customer.id,
        type: CustomerPortalNotificationType.CREDIT_LIMIT_WARNING,
        channel: CustomerPortalNotificationChannel.EMAIL,
        subject: 'Credit Limit Warning',
        message: `Your credit utilization is at ${customer.credit_utilization_percent.toFixed(1)}%. Available credit: ₹${customer.available_credit.toLocaleString()}`,
      });
    }

    return customer;
  }

  async recordAccess(
    organizationId: string,
    customerId: string,
    accessType: CustomerPortalAccessType,
    ipAddress: string,
    userAgent: string,
    metadata?: Record<string, any>,
  ): Promise<CustomerPortalAccessLogEntity> {
    const log = this.accessLogRepo.create({
      organization_id: organizationId,
      customer_id: customerId,
      access_type: accessType,
      ip_address: ipAddress,
      user_agent: userAgent,
      metadata,
      success: true,
    });
    await this.accessLogRepo.save(log);

    await this.customerRepo.increment({ id: customerId }, 'total_orders', accessType === CustomerPortalAccessType.PLACE_ORDER ? 1 : 0);

    return log;
  }

  async getAccessLogs(
    organizationId: string,
    customerId: string,
    page = 1,
    limit = 50,
  ): Promise<{ data: CustomerPortalAccessLogEntity[]; meta: { total: number; total_pages: number; page: number; limit: number } }> {
    const qb = this.accessLogRepo
      .createQueryBuilder('log')
      .where('log.organization_id = :organizationId', { organizationId })
      .andWhere('log.customer_id = :customerId', { customerId })
      .orderBy('log.created_at', 'DESC');

    const total = await qb.getCount();
    const data = await qb.skip((page - 1) * limit).take(limit).getMany();

    return {
      data,
      meta: { total, total_pages: Math.ceil(total / limit), page, limit },
    };
  }

  async sendNotification(params: {
    organizationId: string;
    customerId?: string;
    customer_id?: string;
    type: CustomerPortalNotificationType;
    channel: CustomerPortalNotificationChannel;
    subject: string;
    message: string;
    data?: Record<string, any>;
    relatedEntityId?: string;
    relatedEntityType?: string;
  }): Promise<CustomerPortalNotificationEntity> {
    const notification = this.notificationRepo.create({
      organization_id: params.organizationId,
      customer_id: params.customerId ?? params.customer_id,
      type: params.type,
      channel: params.channel,
      status: CustomerPortalNotificationStatus.PENDING,
      subject: params.subject,
      message: params.message,
      data: params.data,
      related_entity_id: params.relatedEntityId,
      related_entity_type: params.relatedEntityType,
    });
    await this.notificationRepo.save(notification);

    try {
      await this.deliverNotification(notification);
    } catch (error) {
      notification.status = CustomerPortalNotificationStatus.FAILED;
      notification.error_message = error.message;
      await this.notificationRepo.save(notification);
    }

    return notification;
  }

  private async deliverNotification(notification: CustomerPortalNotificationEntity): Promise<void> {
    notification.status = CustomerPortalNotificationStatus.SENT;
    notification.sent_at = new Date();
    await this.notificationRepo.save(notification);

    switch (notification.channel) {
      case CustomerPortalNotificationChannel.EMAIL:
        await this.sendEmail(notification);
        break;
      case CustomerPortalNotificationChannel.SMS:
        await this.sendSms(notification);
        break;
      case CustomerPortalNotificationChannel.WHATSAPP:
        await this.sendWhatsApp(notification);
        break;
      case CustomerPortalNotificationChannel.IN_APP:
        notification.status = CustomerPortalNotificationStatus.DELIVERED;
        notification.delivered_at = new Date();
        break;
      case CustomerPortalNotificationChannel.PUSH:
        await this.sendPush(notification);
        break;
    }

    await this.notificationRepo.save(notification);
  }

  private async sendEmail(notification: CustomerPortalNotificationEntity): Promise<void> {
    // Integration with email service
    console.log(`Sending email to customer ${notification.customer_id}: ${notification.subject}`);
    notification.status = CustomerPortalNotificationStatus.DELIVERED;
    notification.delivered_at = new Date();
  }

  private async sendSms(notification: CustomerPortalNotificationEntity): Promise<void> {
    // Integration with SMS service
    console.log(`Sending SMS to customer ${notification.customer_id}: ${notification.message}`);
    notification.status = CustomerPortalNotificationStatus.DELIVERED;
    notification.delivered_at = new Date();
  }

  private async sendWhatsApp(notification: CustomerPortalNotificationEntity): Promise<void> {
    // Integration with WhatsApp Business API
    console.log(`Sending WhatsApp to customer ${notification.customer_id}: ${notification.message}`);
    notification.status = CustomerPortalNotificationStatus.DELIVERED;
    notification.delivered_at = new Date();
  }

  private async sendPush(notification: CustomerPortalNotificationEntity): Promise<void> {
    // Integration with push notification service
    console.log(`Sending push to customer ${notification.customer_id}: ${notification.subject}`);
    notification.status = CustomerPortalNotificationStatus.DELIVERED;
    notification.delivered_at = new Date();
  }

  async getNotifications(
    organizationId: string,
    customerId: string,
    page = 1,
    limit = 20,
    unreadOnly = false,
  ): Promise<{ data: CustomerPortalNotificationEntity[]; meta: { total: number; total_pages: number; page: number; limit: number } }> {
    const qb = this.notificationRepo
      .createQueryBuilder('notif')
      .where('notif.organization_id = :organizationId', { organizationId })
      .andWhere('notif.customer_id = :customerId', { customerId })
      .orderBy('notif.created_at', 'DESC');

    if (unreadOnly) {
      qb.andWhere('notif.read_at IS NULL');
    }

    const total = await qb.getCount();
    const data = await qb.skip((page - 1) * limit).take(limit).getMany();

    return {
      data,
      meta: { total, total_pages: Math.ceil(total / limit), page, limit },
    };
  }

  async markNotificationRead(
    organizationId: string,
    notificationId: string,
  ): Promise<CustomerPortalNotificationEntity> {
    const notification = await this.notificationRepo.findOne({
      where: { id: notificationId, organization_id: organizationId },
    });
    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    notification.read_at = new Date();
    notification.status = CustomerPortalNotificationStatus.READ;
    await this.notificationRepo.save(notification);

    return notification;
  }

  async getStats(organizationId: string): Promise<CustomerPortalStats> {
    const customers = await this.customerRepo.find({
      where: { organization_id: organizationId },
      select: ['status', 'total_spent', 'total_orders', 'credit_limit', 'credit_used'],
    });

    const totalCustomers = customers.length;
    const activeCustomers = customers.filter(c => c.status === CustomerPortalStatus.ACTIVE).length;
    const pendingApprovals = customers.filter(c => c.status === CustomerPortalStatus.PENDING).length;
    const suspendedCustomers = customers.filter(c => c.status === CustomerPortalStatus.SUSPENDED).length;
    const totalRevenue = customers.reduce((sum, c) => sum + Number(c.total_spent), 0);
    const totalOrders = customers.reduce((sum, c) => sum + c.total_orders, 0);
    const totalCreditLimit = customers.reduce((sum, c) => sum + Number(c.credit_limit), 0);
    const totalCreditUsed = customers.reduce((sum, c) => sum + Number(c.credit_used), 0);

    return {
      total_customers: totalCustomers,
      active_customers: activeCustomers,
      pending_approvals: pendingApprovals,
      suspended_customers: suspendedCustomers,
      total_revenue: totalRevenue,
      avg_order_value: totalOrders > 0 ? totalRevenue / totalOrders : 0,
      total_credit_limit: totalCreditLimit,
      total_credit_used: totalCreditUsed,
      avg_credit_utilization: totalCreditLimit > 0 ? (totalCreditUsed / totalCreditLimit) * 100 : 0,
    };
  }

  async bulkImportCustomers(
    organizationId: string,
    customers: CreateCustomerDto[],
    userId: string,
  ): Promise<{ created: number; failed: number; errors: string[] }> {
    const settings = await this.getSettings(organizationId);
    let created = 0;
    let failed = 0;
    const errors: string[] = [];

    for (const dto of customers) {
      try {
        await this.createCustomer(organizationId, dto, userId);
        created++;
      } catch (error) {
        failed++;
        errors.push(`${dto.email}: ${error.message}`);
      }
    }

    return { created, failed, errors };
  }

  async exportCustomers(organizationId: string): Promise<CustomerPortalEntity[]> {
    return this.customerRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }
}