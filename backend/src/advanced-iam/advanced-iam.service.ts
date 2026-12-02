import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Not } from 'typeorm';
import { PermissionTemplate } from './entities/permission-template.entity';
import { AccessRequest, SessionAnalytics } from './entities/access-request.entity';
import { JustInTimeAccessRequest, RoleHierarchy } from './entities/jit-access.entity';
import { PermissionTemplateType } from './entities/permission-template.entity';
import { User } from '../iam/entities/user.entity';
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
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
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
      permissions: Array.isArray(dto.overrides?.permissions)
        ? dto.overrides.permissions
        : source.permissions,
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

  private roleTemplateView(template: PermissionTemplate) {
    return { ...template, code: template.metadata?.code || template.name, type: template.metadata?.roleType || 'standard', slotCount: template.metadata?.slotCount || 0, is_active: template.status === 'active' };
  }

  async listRoleTemplates(organizationId: string) {
    const templates = await this.listPermissionTemplates(organizationId, { type: PermissionTemplateType.ROLE_BASED });
    return templates.map((template) => this.roleTemplateView(template));
  }

  async getRoleTemplate(organizationId: string, id: string) {
    const template = await this.getPermissionTemplate(id, organizationId);
    if (template.template_type !== PermissionTemplateType.ROLE_BASED) throw new NotFoundException('Role template not found');
    return this.roleTemplateView(template);
  }

  async createRoleTemplate(organizationId: string, actor: User, dto: any) {
    const template = await this.createPermissionTemplate({
      name: dto.name,
      description: dto.description,
      template_type: PermissionTemplateType.ROLE_BASED,
      permissions: dto.permissions || [],
      metadata: { code: dto.code, roleType: dto.type || 'standard', slotCount: dto.slotCount || 0, assignedUserIds: [] },
      is_system: false,
      status: 'active',
    } as any, organizationId, actor.id);
    return this.roleTemplateView(template);
  }

  async updateRoleTemplate(organizationId: string, actor: User, id: string, dto: any) {
    const template = await this.getRoleTemplate(organizationId, id);
    const updated = await this.updatePermissionTemplate(id, {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.permissions !== undefined ? { permissions: dto.permissions } : {}),
      ...(dto.is_active !== undefined ? { status: dto.is_active ? 'active' : 'deprecated' } : {}),
      metadata: { ...(template.metadata || {}), ...(dto.code !== undefined ? { code: dto.code } : {}), ...(dto.type !== undefined ? { roleType: dto.type } : {}), ...(dto.slotCount !== undefined ? { slotCount: dto.slotCount } : {}) },
    } as any, organizationId, actor.id);
    return this.roleTemplateView(updated);
  }

  async deleteRoleTemplate(organizationId: string, actor: User, id: string): Promise<void> {
    await this.getRoleTemplate(organizationId, id);
    return this.deletePermissionTemplate(id, organizationId, actor.id);
  }

  async assignTemplateToUser(organizationId: string, actor: User, userId: string, templateId: string) {
    const [template, user] = await Promise.all([
      this.getRoleTemplate(organizationId, templateId),
      this.userRepository.findOne({ where: { id: userId, organization_id: organizationId } }),
    ]);
    if (!user) throw new NotFoundException('User not found in this organization');
    const assignedUserIds = new Set<string>(template.metadata?.assignedUserIds || []);
    assignedUserIds.add(userId);
    await this.updatePermissionTemplate(templateId, {
      metadata: { ...(template.metadata || {}), assignedUserIds: [...assignedUserIds] },
    }, organizationId, actor.id);
    return { template_id: templateId, user_id: userId, assigned: true };
  }

  private policyView(template: PermissionTemplate) {
    return { id: template.id, name: template.name, description: template.description, priority: Number(template.metadata?.priority || 0), conditions: template.conditions || {}, effect: template.metadata?.effect || { allow: template.permissions || [], deny: [] }, is_active: template.status === 'active', created_at: template.created_at, updated_at: template.updated_at };
  }

  async listPermissionPolicies(organizationId: string) {
    return (await this.listPermissionTemplates(organizationId, { type: PermissionTemplateType.CONDITIONAL })).map((template) => this.policyView(template));
  }

  async getPermissionPolicy(organizationId: string, id: string) {
    const template = await this.getPermissionTemplate(id, organizationId);
    if (template.template_type !== PermissionTemplateType.CONDITIONAL) throw new NotFoundException('Permission policy not found');
    return this.policyView(template);
  }

  async createPermissionPolicy(organizationId: string, actor: User, dto: any) {
    const effect = dto.effect || { allow: [], deny: [] };
    const template = await this.createPermissionTemplate({
      name: dto.name,
      description: dto.description,
      template_type: PermissionTemplateType.CONDITIONAL,
      permissions: [...(effect.allow || []).map((value: string) => String(value)), ...(effect.deny || []).map((value: string) => `!${value}`)],
      conditions: dto.conditions || {},
      metadata: { effect, priority: dto.priority || 0 },
      is_system: false,
      status: 'active',
    } as any, organizationId, actor.id);
    return this.policyView(template);
  }

  async updatePermissionPolicy(organizationId: string, actor: User, id: string, dto: any) {
    const current = await this.getPermissionPolicy(organizationId, id);
    const effect = dto.effect || current.effect;
    const updated = await this.updatePermissionTemplate(id, {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.conditions !== undefined ? { conditions: dto.conditions } : {}),
      ...(dto.is_active !== undefined ? { status: dto.is_active ? 'active' : 'deprecated' } : {}),
      permissions: [...(effect.allow || []).map((value: string) => String(value)), ...(effect.deny || []).map((value: string) => `!${value}`)],
      metadata: { ...(await this.getPermissionTemplate(id, organizationId)).metadata, effect, priority: dto.priority ?? current.priority },
    } as any, organizationId, actor.id);
    return this.policyView(updated);
  }

  async getUserPermissionsWithPolicies(userId: string, organizationId: string, resourceType: string, action: string) {
    const user = await this.userRepository.findOne({ where: { id: userId, organization_id: organizationId } });
    if (!user) throw new NotFoundException('User not found');
    const [roleTemplates, policies] = await Promise.all([
      this.permissionTemplateRepository.find({ where: { organization_id: organizationId, template_type: PermissionTemplateType.ROLE_BASED, status: 'active' } }),
      this.permissionTemplateRepository.find({ where: { organization_id: organizationId, template_type: PermissionTemplateType.CONDITIONAL, status: 'active' } }),
    ]);
    const rolePermissions = roleTemplates.filter((template) => template.metadata?.assignedUserIds?.includes(userId) || template.metadata?.code === user.role)
      .flatMap((template) => template.permissions || []);
    const permission = `${resourceType}:${action}`;
    const principals = new Set([userId, user.role, ...roleTemplates.filter((template) => template.metadata?.assignedUserIds?.includes(userId) || template.metadata?.code === user.role).map((template) => template.metadata?.code).filter(Boolean)]);
    const matching = policies.filter((template) => {
      const conditions = template.conditions || {};
      const resourceTypes = conditions.resource_types;
      const actions = conditions.actions;
      const policyPrincipals = conditions.principals;
      const attributes = conditions.attributes;
      const conditionsMatch = (!Array.isArray(resourceTypes) || !resourceTypes.length || resourceTypes.includes(resourceType) || resourceTypes.includes('*'))
        && (!Array.isArray(actions) || !actions.length || actions.includes(action) || actions.includes('*'))
        && (!Array.isArray(policyPrincipals) || !policyPrincipals.length || policyPrincipals.some((principal: string) => principals.has(principal)))
        && (!attributes || !Object.keys(attributes).length);
      const effect = template.metadata?.effect || {};
      const matches = (candidate: unknown) => typeof candidate === 'string' && [permission, `${resourceType}:*`, `*:${action}`, '*:*'].includes(candidate);
      return conditionsMatch && [...(effect.allow || []), ...(effect.deny || [])].some(matches);
    });
    const denied = matching.some((template) => (template.metadata?.effect?.deny || []).some((candidate: string) => [permission, `${resourceType}:*`, `*:${action}`, '*:*'].includes(candidate)));
    const allowedByPolicy = matching.some((template) => (template.metadata?.effect?.allow || []).some((candidate: string) => [permission, `${resourceType}:*`, `*:${action}`, '*:*'].includes(candidate)));
    const allowed = !denied && (rolePermissions.includes(permission) || allowedByPolicy);
    return { user_id: userId, resource_type: resourceType, action, allowed, permissions: rolePermissions, matched_policies: matching.map((template) => template.id) };
  }

  async getUserPermissionSnapshot(userId: string, organizationId: string) {
    const user = await this.userRepository.findOne({ where: { id: userId, organization_id: organizationId } });
    if (!user) throw new NotFoundException('User not found');
    const templates = await this.permissionTemplateRepository.find({ where: { organization_id: organizationId, template_type: PermissionTemplateType.ROLE_BASED, status: 'active' } });
    const assigned = templates.filter((template) => template.metadata?.assignedUserIds?.includes(userId) || template.metadata?.code === user.role);
    const roles = [...new Set([user.role, ...assigned.map((template) => template.metadata?.code).filter(Boolean)])];
    const permissions = [...new Set(assigned.flatMap((template) => template.permissions || []))];
    return { user_id: userId, roles, rbac_permissions: permissions, assigned_templates: assigned.map((template) => ({ id: template.id, name: template.name, code: template.metadata?.code || template.name })) };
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
      threat_level: dto.threat_level as any,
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
    const autoApproved = dto.pre_approval_required === false;

    const target = await this.userRepository.findOne({ where: { id: dto.target_user_id, organization_id: organizationId } });
    if (!target) throw new NotFoundException('Target user not found in this organization');
    const request = this.jitAccessRequestRepository.create({
      ...dto,
      urgency: dto.urgency as any,
      organization_id: organizationId,
      requester_id: requesterId,
      requested_permissions: dto.permissions,
      granted_at: autoApproved ? now : null,
      expires_at: autoApproved ? expiresAt : null,
      status: autoApproved ? 'approved' : 'pending',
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

  async requestJitAccess(organizationId: string, actor: User, dto: any) {
    const request = await this.createJITAccessRequest({
      target_user_id: actor.id,
      resource_type: dto.subject_type || 'resource',
      resource_id: dto.subject_id || undefined,
      permissions: dto.permissions || [],
      access_type: 'temporary',
      reason: dto.justification,
      justification: dto.justification,
      pre_approval_required: dto.requires_approval !== false,
      auto_revoke_after_minutes: Math.max(1, Math.min(10080, Number(dto.duration_minutes) || 60)),
    } as any, organizationId, actor.id);
    return request;
  }

  async approveJitAccessRequest(organizationId: string, approver: User, requestId: string) {
    const request = await this.jitAccessRequestRepository.findOne({ where: { id: requestId, organization_id: organizationId } });
    if (!request) throw new NotFoundException('JIT access request not found');
    if (request.status !== 'pending') throw new ConflictException('JIT access request is not pending');
    const now = new Date();
    request.status = 'approved';
    request.approved_by = approver.id;
    request.approved_at = now;
    request.granted_at = now;
    request.expires_at = new Date(now.getTime() + (request.auto_revoke_after_minutes || 60) * 60000);
    const saved = await this.jitAccessRequestRepository.save(request);
    await this.auditService.log({ organization_id: organizationId, actor_user_id: approver.id, action: 'jit_access.approve', resource_type: 'jit_access_request', resource_id: requestId });
    return saved;
  }

  async rejectJitAccessRequest(organizationId: string, approver: User, requestId: string, reason?: string) {
    const request = await this.jitAccessRequestRepository.findOne({ where: { id: requestId, organization_id: organizationId } });
    if (!request) throw new NotFoundException('JIT access request not found');
    if (request.status !== 'pending') throw new ConflictException('JIT access request is not pending');
    request.status = 'denied';
    request.approved_by = approver.id;
    request.approved_at = new Date();
    request.approval_notes = reason || null;
    request.audit_metadata = { ...(request.audit_metadata || {}), rejection_reason: reason || null };
    const saved = await this.jitAccessRequestRepository.save(request);
    await this.auditService.log({ organization_id: organizationId, actor_user_id: approver.id, action: 'jit_access.reject', resource_type: 'jit_access_request', resource_id: requestId, metadata: { reason } });
    return saved;
  }

  async generateJitAccessToken(organizationId: string, userId: string, role: string, permissions: string[], expiresAt: Date, issuedBy?: string) {
    const user = await this.userRepository.findOne({ where: { id: userId, organization_id: organizationId } });
    if (!user) throw new NotFoundException('Token user not found in this organization');
    if (!Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date()) throw new BadRequestException('Token expiry must be in the future');
    const durationMinutes = Math.ceil((expiresAt.getTime() - Date.now()) / 60000);
    const token = this.jitAccessRequestRepository.create({
      organization_id: organizationId, requester_id: issuedBy || userId, target_user_id: userId,
      resource_type: 'jit_token', role_assigned: role, requested_permissions: permissions,
      access_type: 'elevated', status: 'approved', granted_at: new Date(), expires_at: expiresAt,
      auto_revoke_after_minutes: durationMinutes,
    } as any) as unknown as JustInTimeAccessRequest;
    const saved = await this.jitAccessRequestRepository.save(token) as JustInTimeAccessRequest;
    await this.auditService.log({ organization_id: organizationId, actor_user_id: issuedBy || userId, action: 'jit_token.create', resource_type: 'jit_access_request', resource_id: saved.id, metadata: { target_user_id: userId, role } });
    return { id: saved.id, token_id: saved.id, user_id: userId, role_assigned: role, permissions, expires_at: expiresAt };
  }

  async validateJitToken(organizationId: string, tokenId: string) {
    const token = await this.jitAccessRequestRepository.findOne({ where: { id: tokenId, organization_id: organizationId, resource_type: 'jit_token' } });
    if (!token || token.status !== 'approved') return null;
    if (!token.expires_at || token.expires_at <= new Date()) {
      token.status = 'expired';
      await this.jitAccessRequestRepository.save(token);
      return null;
    }
    return token;
  }

  async revokeJitToken(organizationId: string, actor: User, tokenId: string, reason?: string) {
    const token = await this.jitAccessRequestRepository.findOne({ where: { id: tokenId, organization_id: organizationId, resource_type: 'jit_token' } });
    if (!token) throw new NotFoundException('JIT token not found');
    if (token.status === 'revoked') return { revoked: true, id: tokenId };
    token.status = 'revoked';
    token.audit_metadata = { ...(token.audit_metadata || {}), revoked_by: actor.id, revoked_at: new Date().toISOString(), revocation_reason: reason || null };
    await this.jitAccessRequestRepository.save(token);
    await this.auditService.log({ organization_id: organizationId, actor_user_id: actor.id, action: 'jit_token.revoke', resource_type: 'jit_access_request', resource_id: tokenId, metadata: { reason } });
    return { revoked: true, id: tokenId };
  }

  async listJITAccessRequests(
    organizationId: string,
    filters?: { status?: string; target_user_id?: string; resource_type?: string },
  ): Promise<JustInTimeAccessRequest[]> {
    const qb = this.jitAccessRequestRepository
      .createQueryBuilder('request')
      .where('request.organization_id = :orgId', { orgId: organizationId })
      .andWhere('request.resource_type <> :tokenType', { tokenType: 'jit_token' });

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
    return this.jitAccessRequestRepository.find({
      where: {
        target_user_id: user_id,
        organization_id: organizationId,
        status: 'approved',
        resource_type: Not('jit_token'),
      },
      // Expiry is filtered below because TypeORM's simple-json compatible
      // date handling differs between supported database drivers.
    }).then((requests) => requests.filter((request) => request.expires_at && request.expires_at > new Date()));
  }

  async extendJITAccess(
    dto: ExtendJITAccessDto,
    organizationId: string,
    extendedBy: string,
  ): Promise<JustInTimeAccessRequest> {
    const request = await this.jitAccessRequestRepository.findOne({ where: { id: dto.jit_request_id, organization_id: organizationId, status: 'approved', resource_type: Not('jit_token') } });

    if (!request) {
      throw new NotFoundException('JIT access request not found or not active');
    }

    if (request.status !== 'approved') {
      throw new BadRequestException('JIT access is not active');
    }

    const additionalMinutes = dto.additional_minutes || 60;
    if (!Number.isFinite(additionalMinutes) || additionalMinutes < 1 || additionalMinutes > 10080) {
      throw new BadRequestException('additional_minutes must be between 1 and 10080');
    }
    if (!request.expires_at || request.expires_at <= new Date()) throw new BadRequestException('JIT access has expired');
    request.expires_at = new Date(request.expires_at.getTime() + additionalMinutes * 60000);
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

  async recordSession(organizationId: string, input: any) {
    const location = [input.city, input.countryCode].filter(Boolean).join(', ') || undefined;
    return this.logSessionActivity(organizationId, input.userId, input.sessionId, {
      device_type: input.deviceType,
      device_name: input.deviceId,
      ip_address: input.ipAddress,
      browser: input.browser,
      os: input.os,
      location,
      session_duration_seconds: input.durationMinutes === undefined ? undefined : Math.max(0, Math.round(Number(input.durationMinutes) * 60)),
      access_patterns: {
        userAgent: input.userAgent,
        latitude: input.latitude,
        longitude: input.longitude,
        city: input.city,
        countryCode: input.countryCode,
      },
    });
  }

  async getUserSessions(organizationId: string, userId: string, limit = 50) {
    return this.sessionAnalyticsRepository.find({
      where: { organization_id: organizationId, user_id: userId },
      order: { last_activity_at: 'DESC' },
      take: Math.max(1, Math.min(100, Number(limit) || 50)),
    });
  }

  async listActiveSessions(organizationId: string) {
    return this.sessionAnalyticsRepository.createQueryBuilder('session')
      .where('session.organization_id = :organizationId', { organizationId })
      .andWhere('session.last_activity_at >= :activeSince', { activeSince: new Date(Date.now() - 30 * 60 * 1000) })
      .orderBy('session.last_activity_at', 'DESC')
      .take(500)
      .getMany();
  }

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
      location?: string;
      session_duration_seconds?: number;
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

    const isNew = !analytics;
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
    if (activity.location) analytics.location = activity.location;
    if (activity.session_duration_seconds !== undefined) analytics.session_duration_seconds = activity.session_duration_seconds;
    analytics.login_count = isNew ? 1 : Math.max(1, analytics.login_count || 0);
    analytics.last_activity_at = new Date();
    analytics.access_patterns = activity.access_patterns;

    return this.sessionAnalyticsRepository.save(analytics);
  }

  async getSessionAnalytics(
    organizationId: string,
    filters?: { user_id?: string; date_from?: string; date_to?: string; risk_level?: string; status?: 'active' | 'ended'; min_risk_score?: number },
  ): Promise<{
    total_sessions: number;
    unique_users: number;
    risk_distribution: Record<string, number>;
    top_devices: Array<{ device_type: string; count: number }>;
    anomalies: SessionAnalytics[];
    geographicDistribution: Array<{ location: string; count: number }>;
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
    if (filters?.status) {
      const activeSince = new Date(Date.now() - 30 * 60 * 1000);
      qb.andWhere(filters.status === 'active' ? 'analytics.last_activity_at >= :activeSince' : '(analytics.last_activity_at IS NULL OR analytics.last_activity_at < :activeSince)', { activeSince });
    }
    if (filters?.min_risk_score !== undefined) {
      const threshold = Number(filters.min_risk_score);
      if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) throw new BadRequestException('min_risk_score must be from 0 to 100');
      qb.andWhere('analytics.anomaly_score >= :minRiskScore', { minRiskScore: threshold / 100 });
    }

    const totalSessions = await qb.getCount();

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

    const sessionRows = await qb.clone().andWhere('analytics.location IS NOT NULL').getMany();
    const geography = new Map<string, number>();
    for (const row of sessionRows) geography.set(row.location, (geography.get(row.location) || 0) + 1);

    return {
      total_sessions: totalSessions,
      unique_users: uniqueUsers,
      risk_distribution: riskDistribution,
      top_devices: topDevices,
      anomalies,
      geographicDistribution: [...geography.entries()].map(([location, count]) => ({ location, count })).sort((a, b) => b.count - a.count),
    };
  }

  private async getSessionRiskDistribution(
    organizationId: string,
    filters?: { user_id?: string; date_from?: string; date_to?: string; risk_level?: string; status?: 'active' | 'ended'; min_risk_score?: number },
  ): Promise<Record<string, number>> {
    const qb = this.sessionAnalyticsRepository
      .createQueryBuilder('analytics')
      .where('analytics.organization_id = :orgId', { orgId: organizationId });

    if (filters?.user_id) qb.andWhere('analytics.user_id = :userId', { userId: filters.user_id });
    if (filters?.date_from) {
      qb.andWhere('analytics.last_activity_at >= :dateFrom', { dateFrom: filters.date_from });
    }
    if (filters?.date_to) {
      qb.andWhere('analytics.last_activity_at <= :dateTo', { dateTo: filters.date_to });
    }
    if (filters?.risk_level) qb.andWhere('analytics.risk_level = :riskLevel', { riskLevel: filters.risk_level });
    if (filters?.status) {
      const activeSince = new Date(Date.now() - 30 * 60 * 1000);
      qb.andWhere(filters.status === 'active' ? 'analytics.last_activity_at >= :activeSince' : '(analytics.last_activity_at IS NULL OR analytics.last_activity_at < :activeSince)', { activeSince });
    }
    if (filters?.min_risk_score !== undefined) qb.andWhere('analytics.anomaly_score >= :minRiskScore', { minRiskScore: Number(filters.min_risk_score) / 100 });

    const results = await qb
      .select('analytics.risk_level', 'risk_level')
      .addSelect('COUNT(*)', 'count')
      .andWhere('analytics.risk_level IS NOT NULL')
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
    filters?: { user_id?: string; date_from?: string; date_to?: string; risk_level?: string; status?: 'active' | 'ended'; min_risk_score?: number },
  ): Promise<Array<{ device_type: string; count: number }>> {
    const qb = this.sessionAnalyticsRepository
      .createQueryBuilder('analytics')
      .where('analytics.organization_id = :orgId', { orgId: organizationId })
      .andWhere('analytics.device_type IS NOT NULL');

    if (filters?.user_id) qb.andWhere('analytics.user_id = :userId', { userId: filters.user_id });
    if (filters?.date_from) {
      qb.andWhere('analytics.last_activity_at >= :dateFrom', { dateFrom: filters.date_from });
    }
    if (filters?.date_to) {
      qb.andWhere('analytics.last_activity_at <= :dateTo', { dateTo: filters.date_to });
    }
    if (filters?.risk_level) qb.andWhere('analytics.risk_level = :riskLevel', { riskLevel: filters.risk_level });
    if (filters?.status) {
      const activeSince = new Date(Date.now() - 30 * 60 * 1000);
      qb.andWhere(filters.status === 'active' ? 'analytics.last_activity_at >= :activeSince' : '(analytics.last_activity_at IS NULL OR analytics.last_activity_at < :activeSince)', { activeSince });
    }
    if (filters?.min_risk_score !== undefined) qb.andWhere('analytics.anomaly_score >= :minRiskScore', { minRiskScore: Number(filters.min_risk_score) / 100 });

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
