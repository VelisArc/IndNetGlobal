import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, QueryRunner, In, Between, Like, ILike } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as bcrypt from 'bcrypt';

import {
  SupplierPortalUser,
  PortalUserStatus,
  PortalUserRole,
} from '../entities/supplier-portal-user.entity';
import { SupplierPortalSession, SessionStatus } from '../entities/supplier-portal-session.entity';
import {
  SupplierPortalInvitation,
  InvitationStatus,
  InvitationType,
} from '../entities/supplier-portal-invitation.entity';
import {
  SupplierPortalNotification,
  NotificationType,
  NotificationChannel,
  NotificationStatus,
} from '../entities/supplier-portal-notification.entity';
import {
  SupplierPortalDocument,
  PortalDocumentType,
  PortalDocumentStatus,
} from '../entities/supplier-portal-document.entity';
import {
  SupplierPortalOrder,
  PortalOrderStatus,
  PortalOrderPriority,
} from '../entities/supplier-portal-order.entity';
import {
  SupplierPortalOrderLine,
  OrderLineStatus,
} from '../entities/supplier-portal-order-line.entity';
import {
  SupplierPortalPerformance,
  PerformanceMetricType,
  PerformancePeriodType,
  PerformanceTrend,
} from '../entities/supplier-portal-performance.entity';
import {
  SupplierPortalOpportunity,
  OpportunityStatus,
  OpportunityType,
  OpportunityPriority,
} from '../entities/supplier-portal-opportunity.entity';

import {
  CreatePortalUserDto,
  UpdatePortalUserDto,
  PortalUserQueryDto,
} from '../dto/supplier-portal-user.dto';
import {
  CreateInvitationDto,
  UpdateInvitationDto,
  AcceptInvitationDto,
  DeclineInvitationDto,
  InvitationQueryDto,
} from '../dto/supplier-portal-invitation.dto';
import {
  CreateNotificationDto,
  NotificationQueryDto,
} from '../dto/supplier-portal-notification.dto';
import {
  UploadDocumentDto,
  UpdateDocumentDto,
  DocumentQueryDto,
} from '../dto/supplier-portal-document.dto';
import {
  CreateOrderDto,
  UpdateOrderDto,
  AcknowledgeOrderDto,
  UpdateOrderLineDto,
  OrderQueryDto,
} from '../dto/supplier-portal-order.dto';
import {
  CreatePerformanceDto,
  PerformanceQueryDto,
} from '../dto/supplier-portal-performance.dto';
import {
  CreateOpportunityDto,
  UpdateOpportunityDto,
  SubmitResponseDto,
  OpportunityQueryDto,
} from '../dto/supplier-portal-opportunity.dto';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Supplier } from '../../srm/entities/supplier.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { CacheService } from '../../cache/cache.service';
import { DocumentService } from '../../document/document.service';
import { EncryptionService } from '../../utils/encryption.service';
import { appConfig } from '../../config/app.config';
import {
  decodeUploadFilename,
  DOCUMENT_EXTENSIONS,
  validateUploadedFile,
} from '../../utils/upload-validation.util';

export interface PortalStats {
  totalUsers: number;
  activeUsers: number;
  pendingInvitations: number;
  totalOrders: number;
  pendingOrders: number;
  totalDocuments: number;
  pendingDocuments: number;
  totalOpportunities: number;
  openOpportunities: number;
  avgPerformanceScore: number;
}

@Injectable()
export class SupplierPortalService {
  private readonly logger = new Logger(SupplierPortalService.name);

  constructor(
    @InjectRepository(SupplierPortalUser)
    private readonly portalUserRepository: Repository<SupplierPortalUser>,
    @InjectRepository(SupplierPortalSession)
    private readonly sessionRepository: Repository<SupplierPortalSession>,
    @InjectRepository(SupplierPortalInvitation)
    private readonly invitationRepository: Repository<SupplierPortalInvitation>,
    @InjectRepository(SupplierPortalNotification)
    private readonly notificationRepository: Repository<SupplierPortalNotification>,
    @InjectRepository(SupplierPortalDocument)
    private readonly documentRepository: Repository<SupplierPortalDocument>,
    @InjectRepository(SupplierPortalOrder)
    private readonly orderRepository: Repository<SupplierPortalOrder>,
    @InjectRepository(SupplierPortalOrderLine)
    private readonly orderLineRepository: Repository<SupplierPortalOrderLine>,
    @InjectRepository(SupplierPortalPerformance)
    private readonly performanceRepository: Repository<SupplierPortalPerformance>,
    @InjectRepository(SupplierPortalOpportunity)
    private readonly opportunityRepository: Repository<SupplierPortalOpportunity>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly platformUserRepository: Repository<User>,
    @InjectRepository(Supplier)
    private readonly supplierRepository: Repository<Supplier>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly cacheService: CacheService,
    private readonly documentService: DocumentService,
    private readonly encryptionService: EncryptionService,
  ) {}

  // ==================== USER MANAGEMENT ====================

  async createPortalUser(
    organizationId: string,
    userId: string,
    dto: CreatePortalUserDto,
  ): Promise<SupplierPortalUser> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const supplier = await this.supplierRepository.findOne({
      where: { id: dto.supplierId, organization_id: organizationId },
    });

    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    const creator = await this.platformUserRepository.findOneByOrFail({ id: userId });

    // Check if user already exists
    const existingUser = await this.portalUserRepository.findOne({
      where: { email: dto.email, organizationId },
    });

    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    const user = this.portalUserRepository.create({
      ...dto,
      organization,
      supplier,
      createdBy: creator,
      status: PortalUserStatus.ACTIVE,
      activatedAt: new Date(),
    });

    const savedUser = await this.portalUserRepository.save(user);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PORTAL_USER_CREATED',
      resourceType: 'supplier_portal_user',
      resourceId: savedUser.id,
      metadata: { email: savedUser.email, role: savedUser.role, supplierId: supplier.id },
    });

    this.eventEmitter.emit('portal.user.created', { user: savedUser, userId });

    return savedUser;
  }

  async updatePortalUser(
    organizationId: string,
    userId: string,
    portalUserId: string,
    dto: UpdatePortalUserDto,
  ): Promise<SupplierPortalUser> {
    const portalUser = await this.portalUserRepository.findOne({
      where: { id: portalUserId, organizationId },
    });

    if (!portalUser) {
      throw new NotFoundException('Portal user not found');
    }

    const updater = await this.platformUserRepository.findOneByOrFail({ id: userId });

    // Check email uniqueness if changed
    if (dto.email && dto.email !== portalUser.email) {
      const existingUser = await this.portalUserRepository.findOne({
        where: { email: dto.email, organizationId },
      });
      if (existingUser) {
        throw new ConflictException('User with this email already exists');
      }
    }

    Object.assign(portalUser, dto, { updatedBy: updater });

    const savedUser = await this.portalUserRepository.save(portalUser);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PORTAL_USER_UPDATED',
      resourceType: 'supplier_portal_user',
      resourceId: portalUserId,
      metadata: { changes: Object.keys(dto) },
    });

    this.eventEmitter.emit('portal.user.updated', { user: savedUser, userId });

    return savedUser;
  }

  async getPortalUser(organizationId: string, portalUserId: string): Promise<SupplierPortalUser> {
    const user = await this.portalUserRepository.findOne({
      where: { id: portalUserId, organizationId },
      relations: ['organization', 'supplier', 'createdBy', 'sessions'],
    });

    if (!user) {
      throw new NotFoundException('Portal user not found');
    }

    return user;
  }

  async getPortalUsers(organizationId: string, query: PortalUserQueryDto): Promise<{ data: SupplierPortalUser[]; total: number }> {
    const qb = this.portalUserRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.organization', 'organization')
      .leftJoinAndSelect('user.supplier', 'supplier')
      .leftJoinAndSelect('user.createdBy', 'createdBy')
      .where('user.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(user.firstName ILIKE :search OR user.lastName ILIKE :search OR user.email ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.status) {
      qb.andWhere('user.status = :status', { status: query.status });
    }

    if (query.role) {
      qb.andWhere('user.role = :role', { role: query.role });
    }

    if (query.supplierId) {
      qb.andWhere('user.supplierId = :supplierId', { supplierId: query.supplierId });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('user.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    const total = await qb.getCount();

    qb.orderBy(`user.${this.getSortField(query.sortBy, ['createdAt', 'updatedAt', 'firstName', 'lastName', 'email', 'status', 'role', 'lastLoginAt'], 'createdAt')}`, query.sortOrder?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async suspendPortalUser(organizationId: string, userId: string, portalUserId: string, reason: string): Promise<void> {
    const portalUser = await this.portalUserRepository.findOne({
      where: { id: portalUserId, organizationId },
    });

    if (!portalUser) {
      throw new NotFoundException('Portal user not found');
    }

    portalUser.status = PortalUserStatus.SUSPENDED;
    portalUser.suspendedAt = new Date();
    portalUser.suspensionReason = reason;
    await this.portalUserRepository.save(portalUser);

    // Revoke all sessions
    await this.sessionRepository.update(
      { userId: portalUserId, status: SessionStatus.ACTIVE },
      { status: SessionStatus.REVOKED, revokedAt: new Date(), revokedReason: reason },
    );

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PORTAL_USER_SUSPENDED',
      resourceType: 'supplier_portal_user',
      resourceId: portalUserId,
      metadata: { reason },
    });

    this.eventEmitter.emit('portal.user.suspended', { userId: portalUserId, reason });
  }

  async activatePortalUser(organizationId: string, userId: string, portalUserId: string): Promise<void> {
    const portalUser = await this.portalUserRepository.findOne({
      where: { id: portalUserId, organizationId },
    });

    if (!portalUser) {
      throw new NotFoundException('Portal user not found');
    }

    portalUser.status = PortalUserStatus.ACTIVE;
    portalUser.suspendedAt = null;
    portalUser.suspensionReason = null;
    await this.portalUserRepository.save(portalUser);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PORTAL_USER_ACTIVATED',
      resourceType: 'supplier_portal_user',
      resourceId: portalUserId,
    });

    this.eventEmitter.emit('portal.user.activated', { userId: portalUserId });
  }

  // ==================== INVITATION MANAGEMENT ====================

  async createInvitation(
    organizationId: string,
    userId: string,
    dto: CreateInvitationDto,
  ): Promise<SupplierPortalInvitation> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const supplier = await this.supplierRepository.findOne({
      where: { id: dto.supplierId, organization_id: organizationId },
    });

    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    const inviter = await this.platformUserRepository.findOneByOrFail({ id: userId });

    // Check if invitation already exists
    const existingInvitation = await this.invitationRepository.findOne({
      where: { email: dto.email, organizationId, status: InvitationStatus.PENDING },
    });

    if (existingInvitation) {
      throw new ConflictException('Pending invitation already exists for this email');
    }

    const token = crypto.randomBytes(32).toString('hex');

    const invitation = this.invitationRepository.create({
      ...dto,
      organization,
      supplier,
      invitedBy: inviter,
      token,
      status: InvitationStatus.PENDING,
    });

    const savedInvitation = await this.invitationRepository.save(invitation);

    // Send invitation email
    await this.sendInvitationEmail(savedInvitation);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PORTAL_INVITATION_CREATED',
      resourceType: 'supplier_portal_invitation',
      resourceId: savedInvitation.id,
      metadata: { email: dto.email, supplierId: dto.supplierId, role: dto.role },
    });

    this.eventEmitter.emit('portal.invitation.created', { invitation: savedInvitation, userId });

    return savedInvitation;
  }

  async acceptInvitation(token: string, dto: AcceptInvitationDto): Promise<SupplierPortalUser> {
    const hashedPassword = await bcrypt.hash(dto.password, 12);
    const result = await this.dataSource.transaction(async (manager) => {
      const invitationRepo = manager.getRepository(SupplierPortalInvitation);
      const invitation = await invitationRepo.findOne({
        where: { token, status: InvitationStatus.PENDING },
        relations: ['organization', 'supplier'],
        ...(this.dataSource.options.type === 'postgres'
          ? { lock: { mode: 'pessimistic_write' as const } }
          : {}),
      });
      if (!invitation) throw new NotFoundException('Invalid or expired invitation');
      if (invitation.expiresAt < new Date()) {
        invitation.status = InvitationStatus.EXPIRED;
        await invitationRepo.save(invitation);
        return { expired: true as const };
      }

      const normalizedEmail = invitation.email.trim().toLowerCase();
      const platformUsers = manager.getRepository(User);
      let platformUser = await platformUsers
        .createQueryBuilder('user')
        .addSelect('user.password_hash')
        .where('LOWER(user.email) = :email', { email: normalizedEmail })
        .getOne();

      if (platformUser) {
        if (
          platformUser.organization_id !== invitation.organizationId ||
          platformUser.role !== 'supplier' ||
          platformUser.status !== 'active' ||
          !(await bcrypt.compare(dto.password, platformUser.password_hash))
        ) {
          throw new ConflictException(
            'This email already belongs to an account. Sign in to that account and ask an administrator to link it to the supplier invitation.',
          );
        }
      } else {
        platformUser = await platformUsers.save(
          platformUsers.create({
            email: normalizedEmail,
            password_hash: hashedPassword,
            organization_id: invitation.organizationId,
            first_name: dto.firstName.trim().slice(0, 100),
            last_name: dto.lastName.trim().slice(0, 100),
            phone: dto.phone?.trim().slice(0, 30),
            role: 'supplier',
            email_verified: true,
            phone_verified: false,
            status: 'active',
          }),
        );
      }

      const portalUsers = manager.getRepository(SupplierPortalUser);
      let portalUser = await portalUsers.findOne({
        where: { email: normalizedEmail, organizationId: invitation.organizationId },
      });
      if (portalUser && (portalUser.id !== platformUser.id || portalUser.supplierId !== invitation.supplierId)) {
        throw new ConflictException('A portal account already exists for this email');
      }
      if (!portalUser) {
        portalUser = portalUsers.create({
          id: platformUser.id,
          organization: invitation.organization,
          organizationId: invitation.organizationId,
          supplier: invitation.supplier,
          supplierId: invitation.supplierId,
          createdById: platformUser.id,
          email: normalizedEmail,
          firstName: dto.firstName.trim().slice(0, 100),
          lastName: dto.lastName.trim().slice(0, 100),
          phone: dto.phone?.trim().slice(0, 30),
          role: invitation.role as PortalUserRole,
          permissions: invitation.permissions,
          status: PortalUserStatus.ACTIVE,
          activatedAt: new Date(),
          passwordHash: hashedPassword,
        });
      } else {
        portalUser.status = PortalUserStatus.ACTIVE;
        portalUser.activatedAt = new Date();
        portalUser.passwordHash = hashedPassword;
      }
      portalUser = await portalUsers.save(portalUser);

      invitation.status = InvitationStatus.ACCEPTED;
      invitation.acceptedAt = new Date();
      invitation.invitedUser = portalUser;
      await invitationRepo.save(invitation);
      return { expired: false as const, invitation, portalUser };
    });

    if (result.expired) throw new BadRequestException('Invitation has expired');
    const { invitation, portalUser: savedUser } = result;
    // TypeORM save returns the assigned hash in memory even though the column
    // is select:false; never echo that instance back through the controller.
    savedUser.passwordHash = undefined;

    // Send welcome notification
    await this.createNotification(invitation.organizationId, {
      type: NotificationType.SUCCESS,
      title: 'Welcome to the Supplier Portal!',
      message: 'Your account has been activated. You can now access the portal.',
      userId: savedUser.id,
    });

    this.eventEmitter.emit('portal.invitation.accepted', { invitation, user: savedUser });

    return savedUser;
  }

  async declineInvitation(token: string, dto: DeclineInvitationDto): Promise<void> {
    const invitation = await this.invitationRepository.findOne({
      where: { token, status: InvitationStatus.PENDING },
    });

    if (!invitation) {
      throw new NotFoundException('Invalid or expired invitation');
    }

    invitation.status = InvitationStatus.DECLINED;
    invitation.declinedAt = new Date();
    invitation.declineReason = dto.declineReason;
    await this.invitationRepository.save(invitation);

    this.eventEmitter.emit('portal.invitation.declined', { invitation, reason: dto.declineReason });
  }

  async getInvitations(organizationId: string, query: InvitationQueryDto): Promise<{ data: SupplierPortalInvitation[]; total: number }> {
    const qb = this.invitationRepository
      .createQueryBuilder('invitation')
      .leftJoinAndSelect('invitation.organization', 'organization')
      .leftJoinAndSelect('invitation.supplier', 'supplier')
      .leftJoinAndSelect('invitation.invitedBy', 'invitedBy')
      .where('invitation.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(invitation.email ILIKE :search OR invitation.firstName ILIKE :search OR invitation.lastName ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.status) {
      qb.andWhere('invitation.status = :status', { status: query.status });
    }

    if (query.type) {
      qb.andWhere('invitation.type = :type', { type: query.type });
    }

    if (query.supplierId) {
      qb.andWhere('invitation.supplierId = :supplierId', { supplierId: query.supplierId });
    }

    if (query.email) {
      qb.andWhere('invitation.email = :email', { email: query.email });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('invitation.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    const total = await qb.getCount();

    qb.orderBy(`invitation.${this.getSortField(query.sortBy, ['createdAt', 'updatedAt', 'email', 'firstName', 'lastName', 'status', 'expiresAt'], 'createdAt')}`, query.sortOrder?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async revokeInvitation(organizationId: string, userId: string, invitationId: string): Promise<void> {
    const invitation = await this.invitationRepository.findOne({
      where: { id: invitationId, organizationId },
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException('Only pending invitations can be revoked');
    }

    invitation.status = InvitationStatus.REVOKED;
    await this.invitationRepository.save(invitation);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PORTAL_INVITATION_REVOKED',
      resourceType: 'supplier_portal_invitation',
      resourceId: invitationId,
    });
  }

  // ==================== NOTIFICATION MANAGEMENT ====================

  async createNotification(
    organizationId: string,
    dto: CreateNotificationDto,
  ): Promise<SupplierPortalNotification> {
    const user = await this.portalUserRepository.findOne({
      where: { id: dto.userId, organizationId },
    });
    if (!user) {
      throw new NotFoundException('Supplier portal user not found');
    }
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });

    const notification = this.notificationRepository.create({
      ...dto,
      user,
      organization,
      organizationId,
      status: NotificationStatus.PENDING,
    });

    const savedNotification = await this.notificationRepository.save(notification);

    // Send notification based on channel
    await this.sendNotification(savedNotification);

    return savedNotification;
  }

  async getNotifications(organizationId: string, query: NotificationQueryDto): Promise<{ data: SupplierPortalNotification[]; total: number }> {
    const qb = this.notificationRepository
      .createQueryBuilder('notification')
      .leftJoinAndSelect('notification.user', 'user')
      .where('notification.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(notification.title ILIKE :search OR notification.message ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('notification.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('notification.status = :status', { status: query.status });
    }

    if (query.userId) {
      qb.andWhere('notification.userId = :userId', { userId: query.userId });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('notification.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    if (query.priority) {
      qb.andWhere('notification.metadata->\'priority\' = :priority', { priority: query.priority });
    }

    const total = await qb.getCount();

    qb.orderBy(`notification.${this.getSortField(query.sortBy, ['createdAt', 'updatedAt', 'title', 'type', 'status', 'channel'], 'createdAt')}`, query.sortOrder?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async markNotificationAsRead(organizationId: string, notificationId: string): Promise<void> {
    const notification = await this.notificationRepository.findOne({
      where: { id: notificationId, organizationId },
    });
    if (!notification) {
      throw new NotFoundException('Notification not found');
    }
    notification.status = NotificationStatus.READ;
    notification.delivery = { ...notification.delivery, readAt: new Date() };
    await this.notificationRepository.save(notification);
  }

  async markAllNotificationsAsRead(organizationId: string, userId: string): Promise<void> {
    const notifications = await this.notificationRepository.find({
      where: { organizationId, userId, status: In([NotificationStatus.SENT, NotificationStatus.DELIVERED]) },
    });
    const readAt = new Date();
    for (const notification of notifications) {
      notification.status = NotificationStatus.READ;
      notification.delivery = { ...notification.delivery, readAt };
    }
    if (notifications.length > 0) {
      await this.notificationRepository.save(notifications);
    }
  }

  // ==================== DOCUMENT MANAGEMENT ====================

  async uploadDocument(
    organizationId: string,
    userId: string,
    dto: UploadDocumentDto,
    file: Express.Multer.File,
    role: string,
  ): Promise<SupplierPortalDocument> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const supplier = await this.supplierRepository.findOne({
      where: { id: dto.supplierId, organization_id: organizationId },
    });

    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    const supplierActor = await this.getSupplierPortalActor(organizationId, userId, role);
    if (supplierActor && supplierActor.supplierId !== dto.supplierId) {
      throw new ForbiddenException('Supplier users can only upload documents for their own supplier account');
    }
    const uploader = await this.platformUserRepository.findOneByOrFail({ id: userId });

    if (!file?.buffer?.length) {
      throw new BadRequestException('A non-empty document file is required');
    }
    const fileName = decodeUploadFilename(file.originalname) || 'supplier-document';
    const mimeType = file.mimetype || 'application/octet-stream';
    const allowedMimeTypes = appConfig.uploadAllowedMimeTypes.map((mime) => mime.trim().toLowerCase());
    if (!allowedMimeTypes.includes(mimeType.toLowerCase())) {
      throw new BadRequestException(`Unsupported file type: ${mimeType}`);
    }
    await validateUploadedFile(
      { ...file, originalname: fileName },
      {
        allowedExtensions: DOCUMENT_EXTENSIONS,
        maxBytes: Number.parseInt(appConfig.uploadMaxSize, 10),
      },
    );
    const uploadResult = await this.documentService.storeUploadedFile(
      organizationId,
      fileName,
      file.buffer,
    );

    const document = this.documentRepository.create({
      ...dto,
      organization,
      supplier,
      uploadedBy: uploader,
      filePath: uploadResult.path,
      fileName,
      mimeType,
      fileSize: uploadResult.fileSize,
      checksum: uploadResult.checksum,
      status: dto.status || PortalDocumentStatus.DRAFT,
    });

    const savedDocument = await this.documentRepository.save(document);

    // Trigger validation
    this.validateDocument(savedDocument.id, file.buffer).catch(err =>
      this.logger.error('Document validation failed', err),
    );

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PORTAL_DOCUMENT_UPLOADED',
      resourceType: 'supplier_portal_document',
      resourceId: savedDocument.id,
      metadata: { type: dto.type, fileName },
    });

    this.eventEmitter.emit('portal.document.uploaded', { document: savedDocument, userId });

    return savedDocument;
  }

  async getDocuments(
    organizationId: string,
    query: DocumentQueryDto,
    userId: string,
    role: string,
  ): Promise<{ data: SupplierPortalDocument[]; total: number }> {
    const supplierUser = await this.getSupplierPortalActor(organizationId, userId, role);
    const qb = this.documentRepository
      .createQueryBuilder('document')
      .leftJoinAndSelect('document.organization', 'organization')
      .leftJoinAndSelect('document.supplier', 'supplier')
      .leftJoinAndSelect('document.uploadedBy', 'uploadedBy')
      .where('document.organizationId = :organizationId', { organizationId });
    if (supplierUser) {
      qb.andWhere('document.supplierId = :actorSupplierId', { actorSupplierId: supplierUser.supplierId });
    }

    if (query.search) {
      qb.andWhere('(document.title ILIKE :search OR document.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('document.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('document.status = :status', { status: query.status });
    }

    if (query.supplierId) {
      qb.andWhere('document.supplierId = :supplierId', { supplierId: query.supplierId });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('document.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    if (query.confidentiality) {
      qb.andWhere('document.metadata->\'confidentiality\' = :confidentiality', {
        confidentiality: query.confidentiality,
      });
    }

    if (query.expiringSoon) {
      const thirtyDaysFromNow = new Date();
      thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
      qb.andWhere('document.metadata->\'expiryDate\' <= :thirtyDaysFromNow', { thirtyDaysFromNow });
      qb.andWhere('document.metadata->\'expiryDate\' IS NOT NULL');
    }

    const total = await qb.getCount();

    qb.orderBy(`document.${this.getSortField(query.sortBy, ['createdAt', 'updatedAt', 'title', 'type', 'status', 'fileName', 'fileSize'], 'createdAt')}`, query.sortOrder?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async getDocumentFile(
    organizationId: string,
    documentId: string,
    userId: string,
    role: string,
  ): Promise<{ buffer: Buffer; fileName: string; mimeType: string }> {
    const supplierUser = await this.getSupplierPortalActor(organizationId, userId, role);
    const document = await this.documentRepository.findOne({
      where: { id: documentId, organizationId, ...(supplierUser ? { supplierId: supplierUser.supplierId } : {}) },
    });
    if (!document) throw new NotFoundException('Document not found');

    return {
      buffer: await this.documentService.readStoredUploadedFile(document.filePath),
      fileName: document.fileName,
      mimeType: document.mimeType,
    };
  }

  async updateDocument(
    organizationId: string,
    userId: string,
    documentId: string,
    dto: UpdateDocumentDto,
    role: string,
  ): Promise<SupplierPortalDocument> {
    const supplierUser = await this.getSupplierPortalActor(organizationId, userId, role);
    const document = await this.documentRepository.findOne({
      where: { id: documentId, organizationId, ...(supplierUser ? { supplierId: supplierUser.supplierId } : {}) },
    });

    if (!document) {
      throw new NotFoundException('Document not found');
    }

    Object.assign(document, dto);
    const savedDocument = await this.documentRepository.save(document);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PORTAL_DOCUMENT_UPDATED',
      resourceType: 'supplier_portal_document',
      resourceId: documentId,
      metadata: { changes: Object.keys(dto) },
    });

    return savedDocument;
  }

  // ==================== ORDER MANAGEMENT ====================

  async createOrder(
    organizationId: string,
    userId: string,
    dto: CreateOrderDto,
  ): Promise<SupplierPortalOrder> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const supplier = await this.supplierRepository.findOne({
      where: { id: dto.supplierId, organization_id: organizationId },
    });

    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    const creator = await this.platformUserRepository.findOneByOrFail({ id: userId });

    const orderNumber = await this.generateOrderNumber(organizationId);

    const { lines, ...orderFields } = dto;
    const order = this.orderRepository.create({
      ...orderFields,
      orderNumber,
      organization,
      supplier,
      createdBy: creator,
      status: PortalOrderStatus.SUBMITTED,
    });

    const savedOrder = await this.orderRepository.save(order);

    // Create order lines
    for (let i = 0; i < lines.length; i++) {
      const lineDto = lines[i];
      const line = this.orderLineRepository.create({
        ...lineDto,
        order: savedOrder,
        organization,
        lineNumber: i + 1,
        lineTotal: Number(lineDto.unitPrice) * Number(lineDto.orderedQuantity) * (1 - (lineDto.discountPercentage || 0) / 100),
        status: OrderLineStatus.PENDING,
      });
      await this.orderLineRepository.save(line);
    }

    // Calculate totals
    await this.calculateOrderTotals(savedOrder.id);

    // Send notification to supplier
    await this.notifySupplierNewOrder(savedOrder);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PORTAL_ORDER_CREATED',
      resourceType: 'supplier_portal_order',
      resourceId: savedOrder.id,
      metadata: { orderNumber, supplierId: dto.supplierId, lineCount: lines.length },
    });

    this.eventEmitter.emit('portal.order.created', { order: savedOrder, userId });

    return savedOrder;
  }

  async getOrders(
    organizationId: string,
    query: OrderQueryDto,
    userId: string,
    role: string,
  ): Promise<{ data: SupplierPortalOrder[]; total: number }> {
    const supplierUser = await this.getSupplierPortalActor(organizationId, userId, role);
    const qb = this.orderRepository
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.organization', 'organization')
      .leftJoinAndSelect('order.supplier', 'supplier')
      .leftJoinAndSelect('order.acknowledgedBy', 'acknowledgedBy')
      .leftJoinAndSelect('order.lines', 'lines')
      .where('order.organizationId = :organizationId', { organizationId });
    if (supplierUser) {
      qb.andWhere('order.supplierId = :actorSupplierId', { actorSupplierId: supplierUser.supplierId });
    }

    if (query.search) {
      qb.andWhere('(order.orderNumber ILIKE :search OR order.externalOrderNumber ILIKE :search OR order.notes ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.status) {
      qb.andWhere('order.status = :status', { status: query.status });
    }

    if (query.priority) {
      qb.andWhere('order.priority = :priority', { priority: query.priority });
    }

    if (query.supplierId) {
      qb.andWhere('order.supplierId = :supplierId', { supplierId: query.supplierId });
    }

    if (query.orderDateFrom) {
      qb.andWhere('order.orderDate >= :orderDateFrom', { orderDateFrom: query.orderDateFrom });
    }

    if (query.orderDateTo) {
      qb.andWhere('order.orderDate <= :orderDateTo', { orderDateTo: query.orderDateTo });
    }

    if (query.deliveryDateFrom) {
      qb.andWhere('order.requestedDeliveryDate >= :deliveryDateFrom', { deliveryDateFrom: query.deliveryDateFrom });
    }

    if (query.deliveryDateTo) {
      qb.andWhere('order.requestedDeliveryDate <= :deliveryDateTo', { deliveryDateTo: query.deliveryDateTo });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('order.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    const total = await qb.getCount();

    qb.orderBy(`order.${this.getSortField(query.sortBy, ['createdAt', 'updatedAt', 'orderNumber', 'orderDate', 'requestedDeliveryDate', 'status', 'priority'], 'createdAt')}`, query.sortOrder?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async acknowledgeOrder(
    organizationId: string,
    userId: string,
    orderId: string,
    dto: AcknowledgeOrderDto,
  ): Promise<SupplierPortalOrder> {
    const order = await this.orderRepository.findOne({
      where: { id: orderId, organizationId },
      relations: ['supplier'],
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const portalUser = await this.getSupplierPortalActor(organizationId, userId, 'supplier');
    if (!portalUser || portalUser.supplierId !== order.supplierId) {
      throw new ForbiddenException('Only supplier users can acknowledge orders');
    }

    order.status = dto.newStatus || PortalOrderStatus.CONFIRMED;
    order.acknowledgedBy = portalUser;
    order.acknowledgedAt = new Date();
    order.supplierNotes = dto.notes;

    const savedOrder = await this.orderRepository.save(order);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'PORTAL_ORDER_ACKNOWLEDGED',
      resourceType: 'supplier_portal_order',
      resourceId: orderId,
      metadata: { newStatus: order.status },
    });

    this.eventEmitter.emit('portal.order.acknowledged', { order: savedOrder, userId });

    return savedOrder;
  }

  async updateOrderLine(
    organizationId: string,
    userId: string,
    lineId: string,
    dto: UpdateOrderLineDto,
    role: string,
  ): Promise<SupplierPortalOrderLine> {
    const supplierUser = await this.getSupplierPortalActor(organizationId, userId, role);
    const line = await this.orderLineRepository.findOne({
      where: { id: lineId, order: { organizationId, ...(supplierUser ? { supplierId: supplierUser.supplierId } : {}) } },
      relations: ['order'],
    });

    if (!line) {
      throw new NotFoundException('Order line not found');
    }

    Object.assign(line, dto);
    const savedLine = await this.orderLineRepository.save(line);

    // Update order totals
    await this.calculateOrderTotals(line.orderId);

    return savedLine;
  }

  // ==================== PERFORMANCE MANAGEMENT ====================

  async recordPerformance(
    organizationId: string,
    dto: CreatePerformanceDto,
  ): Promise<SupplierPortalPerformance> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const supplier = await this.supplierRepository.findOne({
      where: { id: dto.supplierId, organization_id: organizationId },
    });

    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    const changePercentage = dto.previousPeriodValue
      ? ((dto.value - dto.previousPeriodValue) / dto.previousPeriodValue) * 100
      : null;

    let trend: PerformanceTrend | null = null;
    if (changePercentage !== null) {
      if (changePercentage > 5) trend = PerformanceTrend.IMPROVING;
      else if (changePercentage < -5) trend = PerformanceTrend.DECLINING;
      else trend = PerformanceTrend.STABLE;
    }

    const performance = this.performanceRepository.create({
      ...dto,
      organization,
      supplier,
      changePercentage,
      trend,
    });

    const savedPerformance = await this.performanceRepository.save(performance);

    this.eventEmitter.emit('portal.performance.recorded', { performance: savedPerformance });

    return savedPerformance;
  }

  async getPerformance(
    organizationId: string,
    query: PerformanceQueryDto,
    userId: string,
    role: string,
  ): Promise<{ data: SupplierPortalPerformance[]; total: number }> {
    const supplierUser = await this.getSupplierPortalActor(organizationId, userId, role);
    const qb = this.performanceRepository
      .createQueryBuilder('performance')
      .leftJoinAndSelect('performance.organization', 'organization')
      .leftJoinAndSelect('performance.supplier', 'supplier')
      .where('performance.organizationId = :organizationId', { organizationId });
    if (supplierUser) {
      qb.andWhere('performance.supplierId = :actorSupplierId', { actorSupplierId: supplierUser.supplierId });
    }

    if (query.metricType) {
      qb.andWhere('performance.metricType = :metricType', { metricType: query.metricType });
    }

    if (query.periodType) {
      qb.andWhere('performance.periodType = :periodType', { periodType: query.periodType });
    }

    if (query.supplierId) {
      qb.andWhere('performance.supplierId = :supplierId', { supplierId: query.supplierId });
    }

    if (query.periodStartFrom) {
      qb.andWhere('performance.periodStart >= :periodStartFrom', { periodStartFrom: query.periodStartFrom });
    }

    if (query.periodStartTo) {
      qb.andWhere('performance.periodStart <= :periodStartTo', { periodStartTo: query.periodStartTo });
    }

    if (query.periodEndFrom) {
      qb.andWhere('performance.periodEnd >= :periodEndFrom', { periodEndFrom: query.periodEndFrom });
    }

    if (query.periodEndTo) {
      qb.andWhere('performance.periodEnd <= :periodEndTo', { periodEndTo: query.periodEndTo });
    }

    if (query.trend) {
      qb.andWhere('performance.trend = :trend', { trend: query.trend });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('performance.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    const total = await qb.getCount();

    qb.orderBy(`performance.${this.getSortField(query.sortBy, ['periodEnd', 'periodStart', 'createdAt', 'value', 'metricType', 'periodType'], 'periodEnd')}`, query.sortOrder?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async getSupplierScorecard(
    organizationId: string,
    supplierId: string,
    userId: string,
    role: string,
  ): Promise<any> {
    const supplierUser = await this.getSupplierPortalActor(organizationId, userId, role);
    if (supplierUser && supplierUser.supplierId !== supplierId) {
      throw new ForbiddenException('Supplier users can only view their own scorecard');
    }
    const latestPerformance = await this.performanceRepository.find({
      where: { organizationId, supplierId },
      order: { periodEnd: 'DESC' },
    });

    // Group by metric type and get latest for each period type
    const scorecard: Record<string, any> = {};
    for (const perf of latestPerformance) {
      const key = `${perf.metricType}_${perf.periodType}`;
      if (!scorecard[key] || perf.periodEnd > scorecard[key].periodEnd) {
        scorecard[key] = perf;
      }
    }

    return Object.values(scorecard);
  }

  // ==================== OPPORTUNITY MANAGEMENT ====================

  async createOpportunity(
    organizationId: string,
    dto: CreateOpportunityDto,
  ): Promise<SupplierPortalOpportunity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const supplier = await this.supplierRepository.findOne({
      where: { id: dto.supplierId, organization_id: organizationId },
    });

    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    const opportunityNumber = await this.generateOpportunityNumber(organizationId);

    const opportunity = this.opportunityRepository.create({
      ...dto,
      opportunityNumber,
      organization,
      supplier,
      status: OpportunityStatus.OPEN,
    });

    const savedOpportunity = await this.opportunityRepository.save(opportunity);

    // Notify supplier
    await this.notifySupplierNewOpportunity(savedOpportunity);

    this.eventEmitter.emit('portal.opportunity.created', { opportunity: savedOpportunity });

    return savedOpportunity;
  }

  async getOpportunities(
    organizationId: string,
    query: OpportunityQueryDto,
    userId: string,
    role: string,
  ): Promise<{ data: SupplierPortalOpportunity[]; total: number }> {
    const supplierUser = await this.getSupplierPortalActor(organizationId, userId, role);
    const qb = this.opportunityRepository
      .createQueryBuilder('opportunity')
      .leftJoinAndSelect('opportunity.organization', 'organization')
      .leftJoinAndSelect('opportunity.supplier', 'supplier')
      .leftJoinAndSelect('opportunity.assignedTo', 'assignedTo')
      .where('opportunity.organizationId = :organizationId', { organizationId });
    if (supplierUser) {
      qb.andWhere('opportunity.supplierId = :actorSupplierId', { actorSupplierId: supplierUser.supplierId });
    }

    if (query.search) {
      qb.andWhere('(opportunity.title ILIKE :search OR opportunity.description ILIKE :search OR opportunity.opportunityNumber ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.status) {
      qb.andWhere('opportunity.status = :status', { status: query.status });
    }

    if (query.type) {
      qb.andWhere('opportunity.type = :type', { type: query.type });
    }

    if (query.priority) {
      qb.andWhere('opportunity.priority = :priority', { priority: query.priority });
    }

    if (query.supplierId) {
      qb.andWhere('opportunity.supplierId = :supplierId', { supplierId: query.supplierId });
    }

    if (query.assignedToId) {
      qb.andWhere('opportunity.assignedToId = :assignedToId', { assignedToId: query.assignedToId });
    }

    if (query.deadlineFrom) {
      qb.andWhere('opportunity.responseDeadline >= :deadlineFrom', { deadlineFrom: query.deadlineFrom });
    }

    if (query.deadlineTo) {
      qb.andWhere('opportunity.responseDeadline <= :deadlineTo', { deadlineTo: query.deadlineTo });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('opportunity.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    const total = await qb.getCount();

    qb.orderBy(`opportunity.${this.getSortField(query.sortBy, ['createdAt', 'updatedAt', 'title', 'opportunityNumber', 'type', 'status', 'priority', 'responseDeadline', 'publishedAt'], 'createdAt')}`, query.sortOrder?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async submitOpportunityResponse(
    organizationId: string,
    userId: string,
    opportunityId: string,
    dto: SubmitResponseDto,
  ): Promise<SupplierPortalOpportunity> {
    const opportunity = await this.opportunityRepository.findOne({
      where: { id: opportunityId, organizationId },
      relations: ['supplier'],
    });

    if (!opportunity) {
      throw new NotFoundException('Opportunity not found');
    }

    if (opportunity.status !== OpportunityStatus.OPEN && opportunity.status !== OpportunityStatus.INTERESTED) {
      throw new BadRequestException('Opportunity is not accepting responses');
    }

    if (opportunity.responseDeadline && opportunity.responseDeadline < new Date()) {
      throw new BadRequestException('Response deadline has passed');
    }

    const portalUser = await this.getSupplierPortalActor(organizationId, userId, 'supplier');
    if (!portalUser || portalUser.supplierId !== opportunity.supplierId) {
      throw new ForbiddenException('Only supplier users can submit responses');
    }

    opportunity.status = OpportunityStatus.PROPOSAL_SUBMITTED;
    opportunity.response = {
      ...opportunity.response,
      submittedAt: new Date(),
      submittedById: userId,
      documents: dto.documents,
      pricing: dto.pricing,
      technicalProposal: dto.technicalProposal,
    };

    const savedOpportunity = await this.opportunityRepository.save(opportunity);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'OPPORTUNITY_RESPONSE_SUBMITTED',
      resourceType: 'supplier_portal_opportunity',
      resourceId: opportunityId,
    });

    this.eventEmitter.emit('portal.opportunity.response_submitted', { opportunity: savedOpportunity, userId });

    return savedOpportunity;
  }

  // ==================== STATS & DASHBOARD ====================

  async getPortalStats(organizationId: string): Promise<PortalStats> {
    const [
      totalUsers,
      activeUsers,
      pendingInvitations,
      totalOrders,
      pendingOrders,
      totalDocuments,
      pendingDocuments,
      totalOpportunities,
      openOpportunities,
    ] = await Promise.all([
      this.portalUserRepository.count({ where: { organizationId } }),
      this.portalUserRepository.count({ where: { organizationId, status: PortalUserStatus.ACTIVE } }),
      this.invitationRepository.count({ where: { organizationId, status: InvitationStatus.PENDING } }),
      this.orderRepository.count({ where: { organizationId } }),
      this.orderRepository.count({ where: { organizationId, status: In([PortalOrderStatus.SUBMITTED, PortalOrderStatus.CONFIRMED]) } }),
      this.documentRepository.count({ where: { organizationId } }),
      this.documentRepository.count({ where: { organizationId, status: PortalDocumentStatus.SUBMITTED } }),
      this.opportunityRepository.count({ where: { organizationId } }),
      this.opportunityRepository.count({ where: { organizationId, status: In([OpportunityStatus.OPEN, OpportunityStatus.INTERESTED]) } }),
    ]);

    // Calculate average performance score
    const latestPerformance = await this.performanceRepository
      .createQueryBuilder('p')
      .select('AVG(p.value)', 'avgValue')
      .where('p.organizationId = :organizationId', { organizationId })
      .andWhere('p.periodEnd = (SELECT MAX(periodEnd) FROM supplier_portal_performance WHERE organizationId = :organizationId AND metricType = p.metricType AND periodType = p.periodType)')
      .getRawOne();

    return {
      totalUsers,
      activeUsers,
      pendingInvitations,
      totalOrders,
      pendingOrders,
      totalDocuments,
      pendingDocuments,
      totalOpportunities,
      openOpportunities,
      avgPerformanceScore: latestPerformance?.avgValue ? Number(latestPerformance.avgValue) : 0,
    };
  }

  // ==================== PRIVATE HELPER METHODS ====================

  private async generateOrderNumber(organizationId: string): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.orderRepository.count({ where: { organizationId } });
    return `PO-${year}-${String(count + 1).padStart(6, '0')}`;
  }

  private async getSupplierPortalActor(
    organizationId: string,
    userId: string,
    role: string,
  ): Promise<SupplierPortalUser | null> {
    if (role !== 'supplier') return null;
    const identity = await this.platformUserRepository.findOne({
      where: { id: userId, organization_id: organizationId },
    });
    if (!identity || identity.role !== 'supplier' || identity.status !== 'active') {
      throw new ForbiddenException('Supplier account is not active');
    }
    const supplierUser = await this.portalUserRepository
      .createQueryBuilder('portalUser')
      .where('LOWER(portalUser.email) = :email', { email: identity.email.toLowerCase() })
      .andWhere('portalUser.organizationId = :organizationId', { organizationId })
      .andWhere('portalUser.status = :status', { status: PortalUserStatus.ACTIVE })
      .getOne();
    if (!supplierUser) {
      throw new ForbiddenException('Supplier account is not linked to an active portal user');
    }
    return supplierUser;
  }

  private getSortField(value: string | undefined, allowed: readonly string[], fallback: string): string {
    return value && allowed.includes(value) ? value : fallback;
  }

  private async generateOpportunityNumber(organizationId: string): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.opportunityRepository.count({ where: { organizationId } });
    return `OPP-${year}-${String(count + 1).padStart(6, '0')}`;
  }

  private async calculateOrderTotals(orderId: string): Promise<void> {
    const lines = await this.orderLineRepository.find({ where: { orderId } });

    const subtotal = lines.reduce((sum, line) => sum + Number(line.lineTotal), 0);
    const tax = subtotal * 0.1; // Simplified tax calculation
    const total = subtotal + tax;

    await this.orderRepository.update(orderId, {
      totals: {
        subtotal,
        tax,
        shipping: 0,
        discount: 0,
        total,
        currency: lines[0]?.currency || 'USD',
      },
    });
  }

  private async sendInvitationEmail(invitation: SupplierPortalInvitation): Promise<void> {
    const inviteUrl = `${this.configService.get('FRONTEND_URL')}/supplier-portal/invite/${invitation.token}`;

    await this.notificationsService.send({
      channel: 'email',
      config: { to: invitation.email },
      template: 'supplier-portal-invitation',
      data: {
        firstName: invitation.firstName || 'there',
        organizationName: invitation.organization.name,
        supplierName: invitation.supplier?.name,
        role: invitation.role,
        inviteUrl,
        expiresAt: invitation.expiresAt,
        message: invitation.message,
      },
    });
  }

  private async sendNotification(notification: SupplierPortalNotification): Promise<void> {
    const user = notification.user;

    switch (notification.channel) {
      case NotificationChannel.EMAIL:
        await this.notificationsService.send({
          channel: 'email',
          config: { to: user.email },
          template: 'portal-notification',
          data: {
            title: notification.title,
            message: notification.message,
            action: notification.action,
          },
        });
        break;
      case NotificationChannel.PUSH:
        // Push notification implementation
        break;
      case NotificationChannel.SMS:
        // SMS implementation
        break;
      case NotificationChannel.IN_APP:
        // Already saved in database
        break;
    }

    notification.status = NotificationStatus.SENT;
    notification.delivery = { ...notification.delivery, sentAt: new Date() };
    await this.notificationRepository.save(notification);
  }

  private async notifySupplierNewOrder(order: SupplierPortalOrder): Promise<void> {
    // Notify all active supplier portal users
    const supplierUsers = await this.portalUserRepository.find({
      where: {
        organizationId: order.organizationId,
        supplierId: order.supplierId,
        status: PortalUserStatus.ACTIVE,
      },
    });

    for (const user of supplierUsers) {
      await this.createNotification(order.organizationId, {
        type: NotificationType.ORDER_UPDATE,
        title: 'New Purchase Order Received',
        message: `You have received a new purchase order ${order.orderNumber}`,
        channel: NotificationChannel.IN_APP,
        userId: user.id,
        action: {
          label: 'View Order',
          url: `/supplier-portal/orders/${order.id}`,
          type: 'link',
        },
        metadata: { relatedEntityType: 'order', relatedEntityId: order.id },
      });
    }
  }

  private async notifySupplierNewOpportunity(opportunity: SupplierPortalOpportunity): Promise<void> {
    const supplierUsers = await this.portalUserRepository.find({
      where: {
        organizationId: opportunity.organizationId,
        supplierId: opportunity.supplierId,
        status: PortalUserStatus.ACTIVE,
      },
    });

    for (const user of supplierUsers) {
      await this.createNotification(opportunity.organizationId, {
        type: NotificationType.NEW_OPPORTUNITY,
        title: 'New Business Opportunity',
        message: `A new ${opportunity.type.toLowerCase().replace('_', ' ')} opportunity is available`,
        channel: NotificationChannel.IN_APP,
        userId: user.id,
        action: {
          label: 'View Opportunity',
          url: `/supplier-portal/opportunities/${opportunity.id}`,
          type: 'link',
        },
        metadata: { relatedEntityType: 'opportunity', relatedEntityId: opportunity.id, priority: 'high' },
      });
    }
  }

  private async validateDocument(documentId: string, fileBuffer: Buffer): Promise<void> {
    // Document validation logic
    // This would integrate with AI/ML services for validation
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async checkExpiringDocuments(): Promise<void> {
    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);

    const expiringDocuments = await this.documentRepository
      .createQueryBuilder('doc')
      .where('doc.metadata->>\'expiryDate\' IS NOT NULL')
      .andWhere('doc.metadata->>\'expiryDate\' <= :thirtyDaysFromNow', { thirtyDaysFromNow })
      .andWhere('doc.status IN (:...statuses)', { statuses: [PortalDocumentStatus.APPROVED, PortalDocumentStatus.SUBMITTED] })
      .getMany();

    for (const document of expiringDocuments) {
      const users = await this.portalUserRepository.find({
        where: { supplierId: document.supplierId, status: PortalUserStatus.ACTIVE },
      });

      for (const user of users) {
        await this.createNotification(document.organizationId, {
          type: NotificationType.COMPLIANCE_ALERT,
          title: 'Document Expiring Soon',
          message: `Document "${document.title}" expires on ${document.metadata.expiryDate}`,
          channel: NotificationChannel.IN_APP,
          userId: user.id,
          action: {
            label: 'Renew Document',
            url: `/supplier-portal/documents/${document.id}`,
            type: 'link',
          },
          metadata: { priority: 'high', relatedEntityType: 'document', relatedEntityId: document.id },
        });
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async checkExpiringInvitations(): Promise<void> {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);

    const expiringInvitations = await this.invitationRepository.find({
      where: {
        status: InvitationStatus.PENDING,
        expiresAt: Between(new Date(), tomorrow),
      },
    });

    for (const invitation of expiringInvitations) {
      await this.notificationsService.send({
        channel: 'email',
        config: { to: invitation.email },
        template: 'invitation-expiring',
        data: {
          firstName: invitation.firstName || 'there',
          organizationName: invitation.organization.name,
          expiresAt: invitation.expiresAt,
        },
      });
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async cleanupExpiredSessions(): Promise<void> {
    await this.sessionRepository.update(
      { status: SessionStatus.ACTIVE, expiresAt: Between(new Date('2000-01-01'), new Date()) },
      { status: SessionStatus.EXPIRED },
    );
  }
}
