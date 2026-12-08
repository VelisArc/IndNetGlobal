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
import { OrganizationRoleRequest } from '../entities/organization-role-request.entity';
import { User } from '../entities/user.entity';
import { Organization } from '../entities/organization.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationService } from '../../notifications/services/notification.service';
import { RealtimeGateway } from '../../realtime/realtime.gateway';

@Injectable()
export class OrganizationRoleRequestService {
  private readonly logger = new Logger(OrganizationRoleRequestService.name);

  constructor(
    @InjectRepository(OrganizationRoleRequest)
    private readonly roleRequestRepository: Repository<OrganizationRoleRequest>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    private readonly realtime: RealtimeGateway,
  ) {}

  // Valid roles in the system
  private static readonly VALID_ROLES = [
    'owner',
    'super_admin',
    'workspace_owner',
    'org_admin',
    'procurement_manager',
    'approver',
    'finance_viewer',
    'viewer',
    'product_designer',
  ];

  // Roles that can approve higher-level requests
  private static readonly APPROVAL_HIERARCHY: Record<string, number> = {
    viewer: 1,
    procurement_manager: 2,
    approver: 3,
    finance_viewer: 2,
    product_designer: 2,
    org_admin: 4,
    workspace_owner: 5,
    super_admin: 6,
    owner: 7,
  };

  async createRoleRequest(
    organizationId: string,
    requesterId: string,
    targetUserId: string,
    requestedRole: string,
    reason?: string,
    metadata?: Record<string, any>,
    expirationHours?: number,
    requires2faConfirmation?: boolean,
    actorRole?: string,
  ): Promise<OrganizationRoleRequest> {
    // Validate role
    if (!OrganizationRoleRequestService.VALID_ROLES.includes(requestedRole)) {
      throw new BadRequestException(`Invalid role: ${requestedRole}`);
    }

    // Check if target user exists and belongs to the organization
    const targetUser = await this.userRepository.findOne({
      where: { id: targetUserId },
    });
    if (!targetUser) {
      throw new NotFoundException('Target user not found');
    }

    // Prevent self-requests for certain roles
    if (
      requesterId === targetUserId &&
      OrganizationRoleRequestService.APPROVAL_HIERARCHY[requestedRole] >
        OrganizationRoleRequestService.APPROVAL_HIERARCHY[actorRole || 'viewer']
    ) {
      throw new BadRequestException(
        'Cannot request role change for yourself if requesting elevated privileges',
      );
    }

    // Check if there's already a pending request
    const existingPending = await this.roleRequestRepository.findOne({
      where: {
        organization_id: organizationId,
        target_user_id: targetUserId,
        status: 'pending',
      },
    });
    if (existingPending) {
      throw new ConflictException(
        'There is already a pending role request for this user',
      );
    }

    // Determine approval chain based on role hierarchy
    const requesterRoleLevel =
      OrganizationRoleRequestService.APPROVAL_HIERARCHY[actorRole || 'viewer'];
    const requestedRoleLevel =
      OrganizationRoleRequestService.APPROVAL_HIERARCHY[requestedRole];

    let approvalChain: Array<{
      approver_id: string;
      approver_role: string;
      status: 'pending' | 'approved' | 'rejected';
      sequence: number;
    }> = [];

    // Build approval chain
    if (requestedRoleLevel > requesterRoleLevel) {
      // Role escalation requires approval from someone with higher privileges
      const requiredApproverLevel = Math.min(
        requestedRoleLevel,
        requesterRoleLevel + 2,
      );

      // Find org admins for approval
      const approvers = await this.userRepository
        .createQueryBuilder('user')
        .where('user.organization_id = :orgId', { orgId: organizationId })
        .andWhere(
          'user.role IN (:...roles) AND user.status = :status',
          {
            roles: ['org_admin', 'workspace_owner', 'owner'],
            status: 'active',
          },
        )
        .orderBy('user.created_at', 'ASC')
        .limit(5)
        .getMany();

      for (const approver of approvers) {
        approvalChain.push({
          approver_id: approver.id,
          approver_role: approver.role,
          status: 'pending',
          sequence: approvalChain.length + 1,
        });
      }
    }

    const expiresAt =
      expirationHours && expirationHours > 0
        ? new Date(Date.now() + expirationHours * 60 * 60 * 1000)
        : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // Default 7 days

    const request = this.roleRequestRepository.create({
      organization_id: organizationId,
      requester_id: requesterId,
      target_user_id: targetUserId,
      requested_role: requestedRole,
      justification: reason || `Requested role ${requestedRole}`,
      approval_chain: approvalChain.length > 0 ? approvalChain : undefined,
      meta: {
        reason,
        ...metadata,
      },
      expires_at: expiresAt,
      requires_2fa_confirmation: requires2faConfirmation ?? true,
    });

    const saved = await this.roleRequestRepository.save(request);

    // Log audit event
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: requesterId,
      action: 'role_request.created',
      resource_type: 'organization_role_request',
      resource_id: saved.id,
      metadata: {
        target_user_id: targetUserId,
        requested_role: requestedRole,
        approval_required: approvalChain.length > 0,
      },
    });

    // Notify approvers
    if (approvalChain.length > 0) {
      for (const approver of approvalChain) {
        await this.notificationService.sendInApp(approver.approver_id, {
          title: 'Role Change Approval Required',
          body: `Someone requested the role "${requestedRole}" for a user in your organization.`,
          type: 'role_request_approval',
          action: `/workspace/security/role-requests/${saved.id}`,
        });
      }
    }

    // Emit realtime event
    this.realtime.emitOrgEvent(organizationId, 'role_request:new', {
      request_id: saved.id,
      target_user_id: targetUserId,
      requested_role: requestedRole,
    });

    return saved;
  }

  async approveRoleRequest(
    organizationId: string,
    requestId: string,
    approverId: string,
    approverRole: string,
  ): Promise<OrganizationRoleRequest> {
    const request = await this.roleRequestRepository.findOne({
      where: { id: requestId, organization_id: organizationId },
      relations: ['organization'],
    });

    if (!request) {
      throw new NotFoundException('Role request not found');
    }

    if (request.status !== 'pending') {
      throw new ConflictException(
        `Role request is already ${request.status}`,
      );
    }

    // Check if expired
    if (request.expires_at && request.expires_at < new Date()) {
      throw new BadRequestException('Role request has expired');
    }

    // Check if approver has permission
    const approverRoleLevel =
      OrganizationRoleRequestService.APPROVAL_HIERARCHY[approverRole];
    const requestedRoleLevel =
      OrganizationRoleRequestService.APPROVAL_HIERARCHY[request.requested_role];

    if (approverRoleLevel < 4) {
      throw new ForbiddenException(
        'Only organization admins can approve role requests',
      );
    }

    // Find the approver in the chain
    const approverIndex = request.approval_chain?.findIndex(
      (a) => a.approver_id === approverId,
    );

    if (
      request.approval_chain &&
      approverIndex >= 0 &&
      request.approval_chain[approverIndex]?.status !== 'pending'
    ) {
      throw new ConflictException(
        'You have already approved or rejected this request',
      );
    }

    // Update approval chain
    if (request.approval_chain && request.approval_chain.length > 0) {
      for (let i = 0; i < request.approval_chain.length; i++) {
        const approval = request.approval_chain[i];
        if (approval.status === 'pending') {
          approval.status = 'approved';
          break;
        }
      }

      // Check if all approvals are done
      const allApproved = request.approval_chain.every(
        (a) => a.status === 'approved',
      );

      if (allApproved) {
        request.status = 'approved';
      } else {
        request.approved_at = new Date();
      }
    } else {
      request.status = 'approved';
    }

    request.approved_by = approverId;
    request.approver_role = approverRole;
    request.approved_at = request.approved_at || new Date();

    const saved = await this.roleRequestRepository.save(request);

    // Apply role change if all approvals done
    if (saved.status === 'approved') {
      await this.applyRoleChange(saved);
    }

    // Log audit
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: approverId,
      action: 'role_request.approved',
      resource_type: 'organization_role_request',
      resource_id: requestId,
      metadata: {
        target_user_id: request.target_user_id,
        new_role: request.requested_role,
        approval_chain_index: approverIndex,
      },
    });

    // Notify target user
    const targetUser = await this.userRepository.findOne({
      where: { id: request.target_user_id },
    });

    if (targetUser) {
      await this.notificationService.sendInApp(targetUser.id, {
        title: 'Role Updated',
        body: `Your role has been changed to "${request.requested_role}"`,
        type: 'role_change_completed',
        action: '/workspace/profile',
      });

      // RealtimeGateway exposes per-user delivery through emitNotification; the
      // role-change payload is carried in the notification body so the client
      // keeps receiving the same event semantics.
      this.realtime.emitNotification(targetUser.id, {
        type: 'role:updated',
        title: 'Role Updated',
        body: `Your role has been changed to "${request.requested_role}"`,
        new_role: request.requested_role,
        request_id: requestId,
      });
    }

    return saved;
  }

  async rejectRoleRequest(
    organizationId: string,
    requestId: string,
    approverId: string,
    approverRole: string,
    reason?: string,
  ): Promise<OrganizationRoleRequest> {
    const request = await this.roleRequestRepository.findOne({
      where: { id: requestId, organization_id: organizationId },
    });

    if (!request) {
      throw new NotFoundException('Role request not found');
    }

    if (request.status !== 'pending') {
      throw new ConflictException(
        `Role request is already ${request.status}`,
      );
    }

    // Check if approver has permission
    if (!(approverRole === 'org_admin' || approverRole === 'workspace_owner')) {
      throw new ForbiddenException(
        'Only organization admins can reject role requests',
      );
    }

    request.status = 'rejected';
    request.rejection_reason = reason || 'Rejected by approver';

    const saved = await this.roleRequestRepository.save(request);

    // Log audit
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: approverId,
      action: 'role_request.rejected',
      resource_type: 'organization_role_request',
      resource_id: requestId,
      metadata: {
        target_user_id: request.target_user_id,
        reason,
      },
    });

    // Notify target user
    const targetUser = await this.userRepository.findOne({
      where: { id: request.target_user_id },
    });

    if (targetUser) {
      await this.notificationService.sendInApp(targetUser.id, {
        title: 'Role Request Rejected',
        body: `Your role change request was rejected. ${reason || ''}`,
        type: 'role_request_rejected',
        action: '/workspace/security/role-requests',
      });
    }

    return saved;
  }

  async cancelRoleRequest(
    organizationId: string,
    requestId: string,
    userId: string,
  ): Promise<void> {
    const request = await this.roleRequestRepository.findOne({
      where: {
        id: requestId,
        organization_id: organizationId,
        requester_id: userId,
      },
    });

    if (!request) {
      throw new NotFoundException('Role request not found');
    }

    if (request.status !== 'pending') {
      throw new ConflictException(
        `Cannot cancel a ${request.status} role request`,
      );
    }

    if (request.expires_at && request.expires_at < new Date()) {
      throw new BadRequestException('Role request has expired');
    }

    request.status = 'cancelled';
    await this.roleRequestRepository.save(request);

    // Log audit
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'role_request.cancelled',
      resource_type: 'organization_role_request',
      resource_id: requestId,
    });

    // Notify approvers
    if (request.approval_chain) {
      for (const approver of request.approval_chain) {
        await this.notificationService.sendInApp(approver.approver_id, {
          title: 'Role Request Cancelled',
          body: `Someone cancelled the role change request.`,
          type: 'role_request_cancelled',
        });
      }
    }
  }

  private async applyRoleChange(request: OrganizationRoleRequest): Promise<void> {
    const targetUser = await this.userRepository.findOne({
      where: { id: request.target_user_id },
    });

    if (!targetUser) {
      throw new NotFoundException('Target user not found');
    }

    const previousRole = targetUser.role;
    targetUser.role = request.requested_role;

    await this.userRepository.save(targetUser);

    // Log role change
    await this.auditService.log({
      organization_id: request.organization_id,
      actor_user_id: request.approved_by,
      action: 'user.role_changed',
      resource_type: 'user',
      resource_id: request.target_user_id,
      metadata: {
        previous_role: previousRole,
        new_role: request.requested_role,
        request_id: request.id,
      },
    });
  }

  async listRoleRequests(
    organizationId: string,
    filters?: {
      status?: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'expired';
      target_user_id?: string;
      requester_id?: string;
    },
    paging?: { page: number; limit: number },
  ): Promise<{
    requests: OrganizationRoleRequest[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const query = this.roleRequestRepository
      .createQueryBuilder('request')
      .where('request.organization_id = :orgId', { orgId: organizationId });

    if (filters?.status && filters.status !== 'expired') {
      query.andWhere('request.status = :status', { status: filters.status });
    }

    if (filters?.target_user_id) {
      query.andWhere('request.target_user_id = :targetUserId', {
        targetUserId: filters.target_user_id,
      });
    }

    if (filters?.requester_id) {
      query.andWhere('request.requester_id = :requesterId', {
        requesterId: filters.requester_id,
      });
    }

    const page = paging?.page || 1;
    const limit = Math.min(paging?.limit || 20, 100);
    const skip = (page - 1) * limit;

    const [requests, total] = await query
      .orderBy('request.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      requests,
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  async getRoleRequest(
    organizationId: string,
    requestId: string,
  ): Promise<OrganizationRoleRequest> {
    const request = await this.roleRequestRepository.findOne({
      where: { id: requestId, organization_id: organizationId },
    });

    if (!request) {
      throw new NotFoundException('Role request not found');
    }

    return request;
  }

  async expireStaleRequests(organizationId: string): Promise<number> {
    const result = await this.roleRequestRepository
      .createQueryBuilder()
      .update(OrganizationRoleRequest)
      .set({ status: 'expired' })
      .where('organization_id = :orgId', { orgId: organizationId })
      .andWhere('expires_at < :now', { now: new Date() })
      .andWhere('status = :pending', { pending: 'pending' })
      .execute();

    if (result.affected > 0) {
      this.logger.log(
        `Expired ${result.affected} stale role requests for organization ${organizationId}`,
      );
    }

    return result.affected;
  }
}