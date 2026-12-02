import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { PermissionTemplate } from './entities/permission-template.entity';
import { AccessRequest, SessionAnalytics } from './entities/access-request.entity';
import { JustInTimeAccessRequest, RoleHierarchy } from './entities/jit-access.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import {
  CreatePermissionTemplateDto,
  UpdatePermissionTemplateDto,
  ClonePermissionTemplateDto,
  CreateAccessRequestDto,
  ApproveAccessRequestDto,
  CreateJITAccessRequestDto,
  ExtendJITAccessDto,
  JITAccessSummary,
} from './dto';

@Injectable()
export class AdvancedIamService {
  private readonly logger = new Logger(AdvancedIamService.name);

  constructor(
    @InjectRepository(PermissionTemplate)
    private readonly permissionTemplateRepository: Repository<PermissionTemplate>,
    @InjectRepository(AccessRequest)
    private readonly accessRequestRepository: Repository<AccessRequest>,
    @InjectRepository(SessionAnalytics)
    private readonly sessionAnalyticsRepository: Repository<SessionAnalytics>,
    @InjectRepository(JustInTimeAccessRequest)
    private readonly jitAccessRequestRepository: Repository<JustInTimeAccessRequest>,
    @InjectRepository(RoleHierarchy)
    private readonly roleHierarchyRepository: Repository<RoleHierarchy>,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // Permission Templates
  // ============================================================

  async createPermissionTemplate(
    dto: CreatePermissionTemplateDto,
    organizationId: string,
    createdBy: string,
  ): Promise<PermissionTemplate> {
    const template = this.permissionTemplateRepository.create({
      ...dto,
      organization_id: organizationId,
      name: dto.name.trim(),
      is_system: dto.is_system ?? false,
    });

    const saved = await this.permissionTemplateRepository.save(template);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: createdBy,
      action: 'permission_template.create',
      resource_type: 'permission_template',
      resource_id: saved.id,
      metadata: { permissions: dto.permissions },
    });

    return saved;
  }

  async listPermissionTemplates(
    organizationId: string,
    filters?: { status?: string; type?: string; search?: string },
  ): Promise<PermissionTemplate[]> {
    const qb = this.permissionTemplateRepository
      .createQueryBuilder('template')
      .where('template.organization_id = :orgId', { orgId: organizationId });

    if (filters?.status && filters.status !== 'all') {
      qb.andWhere('template.status = :status', { status: filters.status });
    }
    if (filters?.type) {
      qb.andWhere('template.template_type = :type', { type: filters.type });
    }
    if (filters?.search) {
      qb.andWhere(
        '(LOWER(template.name) LIKE LOWER(:search) OR LOWER(template.description) LIKE LOWER(:search))',
        { search: `%${filters.search}%` },
      );
    }

    return qb.orderBy('template.created_at', 'DESC').getMany();
  }

  async getPermissionTemplate(
    id: string,
    organizationId: string,
  ): Promise<PermissionTemplate> {
    const template = await this.permissionTemplateRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!template) {
      throw new NotFoundException('Permission template not found');
    }
    return template;
  }

  async updatePermissionTemplate(
    id: string,
    dto: UpdatePermissionTemplateDto,
    organizationId: string,
    updatedBy: string,
  ): Promise<PermissionTemplate> {
    const template = await this.getPermissionTemplate(id, organizationId);

    const before = { ...template };
    Object.assign(template, dto);
    const saved = await this.permissionTemplateRepository.save(template);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: updatedBy,
      action: 'permission_template.update',
      resource_type: 'permission_template',
      resource_id: id,
      metadata: { changes: this.diffObjects(before, saved) },
    });

    return saved;
  }

  async deletePermissionTemplate(
    id: string,
    organizationId: string,
    deletedBy: string,
  ): Promise<void> {
    const template = await this.getPermissionTemplate(id, organizationId);

    if (template.is_system) {
      throw new ForbiddenException('Cannot delete system permission templates');
    }

    await this.permissionTemplateRepository.remove(template);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: deletedBy,
      action: 'permission_template.delete',
      resource_type: 'permission_template',
      resource_id: id,
    });
  }

  async clonePermissionTemplate(
    dto: ClonePermissionTemplateDto,
    organizationId: string,
    clonedBy: string,
  ): Promise<PermissionTemplate> {
    const source = await this.getPermissionTemplate(
      dto.source_template_id,
      organizationId,
    );

    const cloned = this.permissionTemplateRepository.create({
      ...source,
      ...dto,
      name: dto.new_name,
      description: dto.new_description ?? source.description,
      id: undefined,
      created_at: undefined,
      updated_at: undefined,
      permissions: {
        ...source.permissions,
        ...(dto.overrides?.permissions || {}),
      },
    });

    const saved = await this.permissionTemplateRepository.save(cloned);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: clonedBy,
      action: 'permission_template.clone',
      resource_type: 'permission_template',
      resource_id: saved.id,
      metadata: { source_template_id: dto.source_template_id },
    });

    return saved;
  }

  private diffObjects(before: any, after: any): Record<string, any> {
    const changes: Record<string, any> = {};
    for (const key of Object.keys(after)) {
      if (before[key] !== after[key]) {
        changes[key] = { from: before[key], to: after[key] };
      }
    }
    return changes;
  }

  // ============================================================
  // Access Requests
  // ============================================================

  async createAccessRequest(
    dto: CreateAccessRequestDto,
    organizationId: string,
    requesterId: string,
  ): Promise<AccessRequest> {
    const request = this.accessRequestRepository.create({
      ...dto,
      organization_id: organizationId,
      requester_id: requesterId,
      requested_permissions: dto.permissions,
    });

    const saved = await this.accessRequestRepository.save(request);

    // Notify approvers if auto-approval threshold not met
    if (saved.requested_permissions.length > 5) {
      await this.notificationService.sendInApp(
        null, // Will be sent to relevant approvers
        {
          title: 'Access Request Requires Approval',
          body: `${dto.permissions.length} permissions requested for ${dto.resource_type}`,
          type: 'access_request',
          action: `/workspace/access-requests/${saved.id}`,
        },
      );
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: requesterId,
      action: 'access_request.create',
      resource_type: 'access_request',
      resource_id: saved.id,
      metadata: { resource_type: dto.resource_type, resource_id: dto.resource_id },
    });

    return saved;
  }

  async listAccessRequests(
    organizationId: string,
    filters?: { status?: string; requester_id?: string; resource_type?: string },
  ): Promise<AccessRequest[]> {
    const qb = this.accessRequestRepository
      .createQueryBuilder('request')
      .where('request.organization_id = :orgId', { orgId: organizationId });

    if (filters?.status && filters.status !== 'all') {
      qb.andWhere('request.status = :status', { status: filters.status });
    }
    if (filters?.requester_id) {
      qb.andWhere('request.requester_id = :requesterId', { requesterId: filters.requester_id });
    }
    if (filters?.resource_type) {
      qb.andWhere('request.resource_type = :resourceType', { resourceType: filters.resource_type });
    }

    return qb.orderBy('request.created_at', 'DESC').getMany();
  }

  async getAccessRequest(
    id: string,
    organizationId: string,
  ): Promise<AccessRequest> {
    const request = await this.accessRequestRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!request) {
      throw new NotFoundException('Access request not found');
    }
    return request;
  }

  async approveAccessRequest(
    id: string,
    dto: ApproveAccessRequestDto,
    organizationId: string,
    approverId: string,
  ): Promise<AccessRequest> {
    const request = await this.getAccessRequest(id, organizationId);

    if (request.status !== 'pending') {
      throw new ConflictException('Access request is not pending approval');
    }

    request.status = 'approved';
    request.approved_by = approverId;
    request.approved_at = new Date();
    request.approval_notes = dto.approval_notes;

    const saved = await this.accessRequestRepository.save(request);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: approverId,
      action: 'access_request.approve',
      resource_type: 'access_request',
      resource_id: id,
    });

    return saved;
  }

  async denyAccessRequest(
    id: string,
    organizationId: string,
    denierId: string,
    notes?: string,
  ): Promise<AccessRequest> {
    const request = await this.getAccessRequest(id, organizationId);

    if (request.status !== 'pending') {
      throw new ConflictException('Access request is not pending');
    }

    request.status = 'denied';
    request.approved_by = denierId;
    request.approved_at = new Date();
    request.approval_notes = notes;

    const saved = await this.accessRequestRepository.save(request);

    return saved;
  }

  // ============================================================
  // Just-in-Time Access
  // ============================================================

  async createJITAccessRequest(
    dto: CreateJITAccessRequestDto,
    organizationId: string,
    requesterId: string,
  ): Promise<JustInTimeAccessRequest> {
    const now = new Date();
    const expiresAt = dto.auto_revoke_after_minutes
      ? new Date(now.getTime() + dto.auto_revoke_after_minutes * 60000)
      : new Date(now.getTime() + 60 * 60000); // Default 1 hour

    const request = this.jitAccessRequestRepository.create({
      ...dto,
      organization_id: organizationId,
      requester_id: requesterId,
      granted_at: now,
      expires_at: expiresAt,
      auto_revoke_after_minutes: dto.auto_revoke_after_minutes || 60,
    });

    const saved = await this.jitAccessRequestRepository.save(request);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: requesterId,
      action: 'jit_access_request.create',
      resource_type: 'jit_access_request',
      resource_id: saved.id,
      metadata: { access_type: dto.access_type, urgency: dto.urgency },
    });

    return saved;
  }

  async listJITAccessRequests(
    organizationId: string,
    filters?: { status?: string; target_user_id?: string; resource_type?: string },
  ): Promise<JustInTimeAccessRequest[]> {
    const qb = this.jitAccessRequestRepository
      .createQueryBuilder('request')
      .where('request.organization_id = :orgId', { orgId: organizationId });

    if (filters?.status && filters.status !== 'all') {
      qb.andWhere('request.status = :status', { status: filters.status });
    }
    if (filters?.target_user_id) {
      qb.andWhere('request.target_user_id = :targetUserId', { targetUserId: filters.target_user_id });
    }
    if (filters?.resource_type) {
      qb.andWhere('request.resource_type = :resourceType', { resourceType: filters.resource_type });
    }

    return qb.orderBy('request.created_at', 'DESC').getMany();
  }

  async getActiveJITAccessForUser(
    user_id: string,
    organizationId: string,
  ): Promise<JustInTimeAccessRequest[]> {
    const now = new Date();
    return this.jitAccessRequestRepository.find({
      where: {
        target_user_id: user_id,
        organization_id: organizationId,
        status: 'approved',
      },
    });
  }

  async extendJITAccess(
    dto: ExtendJITAccessDto,
    organizationId: string,
    extendedBy: string,
  ): Promise<JustInTimeAccessRequest> {
    const request = await this.getActiveJITAccessForUser(dto.jit_request_id, organizationId)
      .then(reqs => reqs.find(r => r.id === dto.jit_request_id))
      .catch(() => null);

    if (!request) {
      throw new NotFoundException('JIT access request not found or not active');
    }

    if (request.status !== 'approved') {
      throw new BadRequestException('JIT access is not active');
    }

    const additionalMinutes = dto.additional_minutes || 60;
    request.expires_at = new Date(request.expires_at!.getTime() + additionalMinutes * 60000);
    request.extension_count = (request.extension_count || 0) + 1;

    const saved = await this.jitAccessRequestRepository.save(request);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: extendedBy,
      action: 'jit_access.extend',
      resource_type: 'jit_access_request',
      resource_id: request.id,
      metadata: { additional_minutes: additionalMinutes },
    });

    return saved;
  }

  // ============================================================
  // Role Hierarchy Management
  // ============================================================

  async createRoleHierarchy(
    organizationId: string,
    parentRole: string,
    childRole: string,
    notes?: string,
  ): Promise<RoleHierarchy> {
    const existing = await this.roleHierarchyRepository.findOne({
      where: {
        organization_id: organizationId,
        parent_role: parentRole,
        child_role: childRole,
      },
    });

    if (existing) {
      throw new ConflictException('Role hierarchy relationship already exists');
    }

    // Calculate inheritance depth
    const parentDepth = await this.getRoleDepth(childRole, organizationId);

    const hierarchy = this.roleHierarchyRepository.create({
      organization_id: organizationId,
      parent_role: parentRole,
      child_role: childRole,
      inheritance_depth: parentDepth + 1,
      notes,
    });

    const saved = await this.roleHierarchyRepository.save(hierarchy);

    return saved;
  }

  private async getRoleDepth(role: string, organizationId: string): Promise<number> {
    const directParents = await this.roleHierarchyRepository.find({
      where: {
        organization_id: organizationId,
        child_role: role,
      },
    });

    if (!directParents.length) {
      return 0;
    }

    const maxParentDepth = await Promise.all(
      directParents.map(async (parent) => {
        const parentDepth = await this.getRoleDepth(parent.parent_role, organizationId);
        return parentDepth;
      }),
    ).then(depths => Math.max(...depths));

    return maxParentDepth + 1;
  }

  async listRoleHierarchies(
    organizationId: string,
  ): Promise<Array<{ parent_role: string; child_role: string; inheritance_depth: number }>> {
    return this.roleHierarchyRepository.find({
      where: { organization_id: organizationId },
    }).then(hierarchies => hierarchies.map(h => ({
      parent_role: h.parent_role,
      child_role: h.child_role,
      inheritance_depth: h.inheritance_depth,
    })));
  }

  async deleteRoleHierarchy(
    organizationId: string,
    parentRole: string,
    childRole: string,
  ): Promise<void> {
    const hierarchy = await this.roleHierarchyRepository.findOne({
      where: {
        organization_id: organizationId,
        parent_role: parentRole,
        child_role: childRole,
      },
    });

    if (!hierarchy) {
      throw new NotFoundException('Role hierarchy relationship not found');
    }

    await this.roleHierarchyRepository.remove(hierarchy);
  }

  // ============================================================
  // Session Analytics
  // ============================================================

  async logSessionActivity(
    organizationId: string,
    userId: string,
    sessionId: string,
    activity: {
      device_type?: string;
      device_name?: string;
      ip_address?: string;
      browser?: string;
      os?: string;
      access_patterns?: Record<string, any>;
    },
  ): Promise<SessionAnalytics> {
    let analytics = await this.sessionAnalyticsRepository.findOne({
      where: {
        organization_id: organizationId,
        user_id: userId,
        session_id: sessionId,
      },
    });

    if (!analytics) {
      analytics = this.sessionAnalyticsRepository.create({
        organization_id: organizationId,
        user_id: userId,
        session_id: sessionId,
      });
    }

    if (activity.device_type) analytics.device_type = activity.device_type;
    if (activity.device_name) analytics.device_name = activity.device_name;
    if (activity.ip_address) analytics.ip_address = activity.ip_address;
    if (activity.browser) analytics.browser = activity.browser;
    if (activity.os) analytics.os = activity.os;
    analytics.login_count = (analytics.login_count || 0) + 1;
    analytics.last_activity_at = new Date();
    analytics.access_patterns = activity.access_patterns;

    return this.sessionAnalyticsRepository.save(analytics);
  }

  async getSessionAnalytics(
    organizationId: string,
    filters?: {
      user_id?: string;
      date_from?: string;
      date_to?: string;
      risk_level?: string;
    },
  ): Promise<{
    total_sessions: number;
    unique_users: number;
    risk_distribution: Record<string, number>;
    top_devices: Array<{ device_type: string; count: number }>;
    anomalies: SessionAnalytics[];
  }> {
    const qb = this.sessionAnalyticsRepository
      .createQueryBuilder('analytics')
      .where('analytics.organization_id = :orgId', { orgId: organizationId });

    if (filters?.user_id) {
      qb.andWhere('analytics.user_id = :userId', { userId: filters.user_id });
    }
    if (filters?.date_from) {
      qb.andWhere('analytics.last_activity_at >= :dateFrom', { dateFrom: filters.date_from });
    }
    if (filters?.date_to) {
      qb.andWhere('analytics.last_activity_at <= :dateTo', { dateTo: filters.date_to });
    }
    if (filters?.risk_level) {
      qb.andWhere('analytics.risk_level = :riskLevel', { riskLevel: filters.risk_level });
    }

    const [totalSessions] = await qb.getCount();

    // Get unique users
    const uniqueUsers = await qb.clone()
      .select('COUNT(DISTINCT analytics.user_id)', 'count')
      .getRawOne()
      .then(r => parseInt(r.count, 10));

    // Get risk distribution
    const riskDistribution = await this.getSessionRiskDistribution(organizationId, filters);

    // Get top devices
    const topDevices = await this.getSessionTopDevices(organizationId, filters);

    // Get anomalies
    const anomalies = await qb.clone()
      .andWhere('analytics.anomaly_score > :threshold', { threshold: 0.7 })
      .orderBy('analytics.anomaly_score', 'DESC')
      .limit(50)
      .getMany();

    return {
      total_sessions: totalSessions,
      unique_users: uniqueUsers,
      risk_distribution: riskDistribution,
      top_devices: topDevices,
      anomalies,
    };
  }

  private async getSessionRiskDistribution(
    organizationId: string,
    filters?: { date_from?: string; date_to?: string },
  ): Promise<Record<string, number>> {
    const qb = this.sessionAnalyticsRepository
      .createQueryBuilder('analytics')
      .where('analytics.organization_id = :orgId', { orgId: organizationId });

    if (filters?.date_from) {
      qb.andWhere('analytics.last_activity_at >= :dateFrom', { dateFrom: filters.date_from });
    }
    if (filters?.date_to) {
      qb.andWhere('analytics.last_activity_at <= :dateTo', { dateTo: filters.date_to });
    }

    const results = await qb
      .select('analytics.risk_level', 'risk_level')
      .addSelect('COUNT(*)', 'count')
      .where('analytics.risk_level IS NOT NULL')
      .groupBy('analytics.risk_level')
      .getRawMany();

    const distribution: Record<string, number> = {
      low: 0,
      medium: 0,
      high: 0,
      critical: 0,
    };

    for (const row of results) {
      const level = row.risk_level;
      if (level) {
        distribution[level] = parseInt(row.count, 10);
      }
    }

    return distribution;
  }

  private async getSessionTopDevices(
    organizationId: string,
    filters?: { date_from?: string; date_to?: string },
  ): Promise<Array<{ device_type: string; count: number }>> {
    const qb = this.sessionAnalyticsRepository
      .createQueryBuilder('analytics')
      .where('analytics.organization_id = :orgId', { orgId: organizationId })
      .andWhere('analytics.device_type IS NOT NULL');

    if (filters?.date_from) {
      qb.andWhere('analytics.last_activity_at >= :dateFrom', { dateFrom: filters.date_from });
    }
    if (filters?.date_to) {
      qb.andWhere('analytics.last_activity_at <= :dateTo', { dateTo: filters.date_to });
    }

    const results = await qb
      .select('analytics.device_type', 'device_type')
      .addSelect('COUNT(*)', 'count')
      .groupBy('analytics.device_type')
      .orderBy('count', 'DESC')
      .limit(10)
      .getRawMany();

    return results.map(r => ({
      device_type: r.device_type,
      count: parseInt(r.count, 10),
    }));
  }
}