import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { DataAccessRequest, AccessRequestType, AccessRequestStatus, AccessRequestUrgency } from '../entities/data-access-request.entity';
import { DataClassification } from '../entities/data-classification.entity';
import { DataPolicy, PolicyStatus, PolicyType } from '../entities/data-policy.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { NotificationsModule } from '../../notifications/notifications.module';

export interface AccessRequestResult {
  request: DataAccessRequest;
  policyDecision?: {
    allowed: boolean;
    conditions: any[];
    requiredApprovals: string[];
  };
}

@Injectable()
export class DataAccessService {
  private readonly logger = new Logger(DataAccessService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(DataAccessRequest)
    private readonly accessRequestRepo: Repository<DataAccessRequest>,
    @InjectRepository(DataClassification)
    private readonly classificationRepo: Repository<DataClassification>,
    @InjectRepository(DataPolicy)
    private readonly policyRepo: Repository<DataPolicy>,
  ) {}

  async requestAccess(data: Partial<DataAccessRequest>): Promise<AccessRequestResult> {
    const requestNumber = await this.generateRequestNumber(data.organization_id!);

    // Evaluate applicable policies
    const policyDecision = await this.evaluateAccessPolicies(data);

    const request = this.accessRequestRepo.create({
      ...data,
      request_number: requestNumber,
      status: policyDecision.allowed ? AccessRequestStatus.PENDING : AccessRequestStatus.UNDER_REVIEW,
      approval_conditions: policyDecision.conditions.length > 0 || policyDecision.requiredApprovals.length > 0
        ? {
            conditions: policyDecision.conditions,
            requiredApprovals: policyDecision.requiredApprovals,
          }
        : undefined,
    });

    const saved = await this.accessRequestRepo.save(request);

    // Notify approvers
    await this.notifyApprovers(saved, policyDecision.requiredApprovals);

    return { request: saved, policyDecision };
  }

  private async evaluateAccessPolicies(data: Partial<DataAccessRequest>): Promise<{
    allowed: boolean;
    conditions: any[];
    requiredApprovals: string[];
  }> {
    const policies = await this.policyRepo.find({
      where: {
        organization_id: data.organization_id,
        status: PolicyStatus.ACTIVE,
        type: PolicyType.ACCESS_CONTROL,
      },
    });

    const context = {
      system: data.system_name,
      dataset: data.entity_name,
      field: data.field_names?.[0],
      userRoles: [data.requester_role],
      region: data.metadata?.region,
    };

    let allowed = true;
    const conditions: any[] = [];
    const requiredApprovals: string[] = [];

    for (const policy of policies) {
      // Check scope
      let inScope = false;
      switch (policy.scope) {
        case 'organization':
          inScope = true;
          break;
        case 'system':
          inScope = policy.scope_value === data.system_name;
          break;
        case 'dataset':
          inScope = policy.scope_value === data.entity_name;
          break;
        case 'field':
          inScope = data.field_names?.includes(policy.scope_value) ?? false;
          break;
        case 'user_role':
          inScope = (context.userRoles || []).includes(policy.scope_value);
          break;
      }

      if (!inScope) continue;

      // Check conditions
      if (policy.policy_rules?.conditions) {
        const conditionsMet = policy.policy_rules.conditions.every(condition => {
          const fieldValue = context[condition.field];
          return this.evaluateCondition(fieldValue, condition.operator, condition.value);
        });

        if (!conditionsMet) continue;
      }

      // Apply actions
      for (const action of policy.policy_rules.actions) {
        switch (action.type) {
          case 'allow':
            allowed = true;
            break;
          case 'deny':
            allowed = false;
            break;
          case 'require_approval':
            allowed = true;
            if (action.parameters.approver_roles) {
              requiredApprovals.push(...action.parameters.approver_roles);
            }
            break;
          case 'mask':
            conditions.push({ type: 'mask', fields: action.parameters.fields });
            break;
          case 'encrypt':
            conditions.push({ type: 'encrypt', fields: action.parameters.fields });
            break;
          case 'audit':
            conditions.push({ type: 'audit', action: action.parameters });
            break;
          case 'notify':
            conditions.push({ type: 'notify', recipients: action.parameters.recipients });
            break;
        }
      }
    }

    // Check classification-based restrictions
    if (data.data_classification_id) {
      const classification = await this.classificationRepo.findOne({
        where: { id: data.data_classification_id },
      });

      if (classification) {
        if (classification.access_restrictions) {
          if (classification.access_restrictions.requires_approval) {
            allowed = true;
            requiredApprovals.push(...classification.access_restrictions.allowed_roles);
          }
          if (classification.access_restrictions.allowed_roles.length > 0) {
            const hasRole = classification.access_restrictions.allowed_roles.some(r =>
              (data.requester_role || '').includes(r)
            );
            if (!hasRole) {
              allowed = false;
            }
          }
        }

        if (classification.sharing_restrictions) {
          if (classification.sharing_restrictions.external_sharing === 'prohibited') {
            conditions.push({ type: 'external_sharing_prohibited' });
          }
        }
      }
    }

    return { allowed, conditions, requiredApprovals: [...new Set(requiredApprovals)] };
  }

  private evaluateCondition(value: any, operator: string, expected: any): boolean {
    switch (operator) {
      case 'equals': return value === expected;
      case 'not_equals': return value !== expected;
      case 'contains': return String(value).includes(String(expected));
      case 'greater_than': return Number(value) > Number(expected);
      case 'less_than': return Number(value) < Number(expected);
      case 'in': return Array.isArray(expected) && expected.includes(value);
      case 'not_in': return Array.isArray(expected) && !expected.includes(value);
      default: return false;
    }
  }

  private async generateRequestNumber(organizationId: string): Promise<string> {
    const prefix = 'DAR';
    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, '0');

    const lastRequest = await this.accessRequestRepo
      .createQueryBuilder('request')
      .where('request.organization_id = :orgId', { orgId: organizationId })
      .andWhere('request.request_number LIKE :pattern', { pattern: `${prefix}-${year}${month}%` })
      .orderBy('request.request_number', 'DESC')
      .getOne();

    let sequence = 1;
    if (lastRequest) {
      const lastSeq = parseInt(lastRequest.request_number.split('-').pop() || '0', 10);
      sequence = lastSeq + 1;
    }

    return `${prefix}-${year}${month}-${String(sequence).padStart(4, '0')}`;
  }

  private async notifyApprovers(request: DataAccessRequest, approverRoles: string[]): Promise<void> {
    this.logger.log(`Notifying approvers for request ${request.request_number}: ${approverRoles.join(', ')}`);
    // Would integrate with notifications module
  }

  async getRequest(id: string): Promise<DataAccessRequest | null> {
    return this.accessRequestRepo.findOne({
      where: { id },
      relations: ['requester', 'requester_manager', 'approved_by', 'rejected_by', 'revoked_by'],
    });
  }

  async getRequests(organizationId: string, filters?: {
    status?: AccessRequestStatus;
    requesterId?: string;
    type?: AccessRequestType;
    urgency?: AccessRequestUrgency;
    dateFrom?: Date;
    dateTo?: Date;
  }): Promise<DataAccessRequest[]> {
    const query = this.accessRequestRepo.createQueryBuilder('request')
      .where('request.organization_id = :orgId', { orgId: organizationId })
      .leftJoinAndSelect('request.requester', 'requester')
      .leftJoinAndSelect('request.approved_by', 'approved_by')
      .leftJoinAndSelect('request.rejected_by', 'rejected_by')
      .orderBy('request.created_at', 'DESC');

    if (filters?.status) query.andWhere('request.status = :status', { status: filters.status });
    if (filters?.requesterId) query.andWhere('request.requester_id = :requesterId', { requesterId: filters.requesterId });
    if (filters?.type) query.andWhere('request.type = :type', { type: filters.type });
    if (filters?.urgency) query.andWhere('request.urgency = :urgency', { urgency: filters.urgency });
    if (filters?.dateFrom) query.andWhere('request.created_at >= :dateFrom', { dateFrom: filters.dateFrom });
    if (filters?.dateTo) query.andWhere('request.created_at <= :dateTo', { dateTo: filters.dateTo });

    return query.getMany();
  }

  async processRequest(
    requestId: string,
    decision: 'approve' | 'reject',
    approverId: string,
    conditions?: {
      approvedFrom?: Date;
      approvedUntil?: Date;
      conditions?: any[];
    }
  ): Promise<DataAccessRequest | null> {
    const request = await this.getRequest(requestId);
    if (!request) return null;

    if (request.status !== AccessRequestStatus.PENDING && request.status !== AccessRequestStatus.UNDER_REVIEW) {
      throw new Error('Request already processed');
    }

    if (decision === 'approve') {
      request.status = AccessRequestStatus.APPROVED;
      request.approved_by_id = approverId;
      request.approved_at = new Date();
      request.approved_access_from = conditions?.approvedFrom || request.requested_access_from;
      request.approved_access_until = conditions?.approvedUntil || request.requested_access_until;
      request.approval_conditions = {
        ...(request.approval_conditions || {}),
        conditions: conditions?.conditions ?? request.approval_conditions?.conditions ?? [],
      };

      // Grant actual access (would integrate with IAM)
      await this.grantAccess(request);
    } else {
      request.status = AccessRequestStatus.REJECTED;
      request.rejected_by_id = approverId;
      request.rejected_at = new Date();
      request.rejection_reason = conditions?.conditions?.find(c => c.type === 'rejection_reason')?.parameters?.reason
        || conditions?.conditions?.find(c => c.type === 'rejection_reason')?.reason
        || 'Rejected by approver';
    }

    return this.accessRequestRepo.save(request);
  }

  private async grantAccess(request: DataAccessRequest): Promise<void> {
    this.logger.log(`Granting access for request ${request.request_number}`);
    // Would integrate with IAM to grant actual permissions
    request.access_granted_at = new Date();
    await this.accessRequestRepo.save(request);
  }

  async revokeAccess(requestId: string, revokerId: string, reason: string): Promise<DataAccessRequest | null> {
    const request = await this.getRequest(requestId);
    if (!request) return null;

    if (request.status !== AccessRequestStatus.APPROVED && request.status !== AccessRequestStatus.COMPLETED) {
      throw new Error('Can only revoke approved or completed access');
    }

    request.status = AccessRequestStatus.REVOKED;
    request.revoked_by_id = revokerId;
    request.revoked_at = new Date();
    request.revocation_reason = reason;
    request.access_revoked_at = new Date();

    // Revoke actual access (would integrate with IAM)
    await this.revokeActualAccess(request);

    return this.accessRequestRepo.save(request);
  }

  private async revokeActualAccess(request: DataAccessRequest): Promise<void> {
    this.logger.log(`Revoking access for request ${request.request_number}`);
    // Would integrate with IAM to revoke permissions
  }

  async expireAccessRequests(): Promise<number> {
    const now = new Date();
    const expired = await this.accessRequestRepo
      .createQueryBuilder('request')
      .where('request.status IN (:...statuses)', {
        statuses: [AccessRequestStatus.APPROVED, AccessRequestStatus.COMPLETED],
      })
      .andWhere('request.approved_access_until IS NOT NULL')
      .andWhere('request.approved_access_until < :now', { now })
      .getMany();

    for (const request of expired) {
      request.status = AccessRequestStatus.EXPIRED;
      request.access_revoked_at = now;
      await this.accessRequestRepo.save(request);
      await this.revokeActualAccess(request);
    }

    return expired.length;
  }

  async getPendingApprovals(userId: string, organizationId: string): Promise<DataAccessRequest[]> {
    // Find requests where user is an approver (manager, role-based, etc.)
    return this.accessRequestRepo
      .createQueryBuilder('request')
      .where('request.organization_id = :orgId', { orgId: organizationId })
      .andWhere('request.status IN (:...statuses)', {
        statuses: [AccessRequestStatus.PENDING, AccessRequestStatus.UNDER_REVIEW],
      })
      .andWhere('(request.requester_manager_id = :userId OR request.approval_conditions @> :roles)', {
        userId,
        roles: JSON.stringify({ requiredApprovals: [userId] }),
      })
      .orderBy('request.urgency', 'DESC')
      .addOrderBy('request.created_at', 'ASC')
      .getMany();
  }

  async getAccessStats(organizationId: string): Promise<{
    totalRequests: number;
    byStatus: Record<AccessRequestStatus, number>;
    byType: Record<AccessRequestType, number>;
    byUrgency: Record<AccessRequestUrgency, number>;
    pendingApprovals: number;
    overdueRequests: number;
    avgApprovalTimeHours: number;
  }> {
    const requests = await this.accessRequestRepo.find({
      where: { organization_id: organizationId },
    });

    const stats = {
      totalRequests: requests.length,
      byStatus: {} as Record<AccessRequestStatus, number>,
      byType: {} as Record<AccessRequestType, number>,
      byUrgency: {} as Record<AccessRequestUrgency, number>,
      pendingApprovals: 0,
      overdueRequests: 0,
      avgApprovalTimeHours: 0,
    };

    let totalApprovalTime = 0;
    let approvedCount = 0;

    for (const request of requests) {
      stats.byStatus[request.status] = (stats.byStatus[request.status] || 0) + 1;
      stats.byType[request.type] = (stats.byType[request.type] || 0) + 1;
      stats.byUrgency[request.urgency] = (stats.byUrgency[request.urgency] || 0) + 1;

      if (request.status === AccessRequestStatus.PENDING || request.status === AccessRequestStatus.UNDER_REVIEW) {
        stats.pendingApprovals++;
        if (request.requested_access_until && new Date(request.requested_access_until) < new Date()) {
          stats.overdueRequests++;
        }
      }

      if (request.status === AccessRequestStatus.APPROVED && request.approved_at) {
        approvedCount++;
        totalApprovalTime += request.approved_at.getTime() - request.created_at.getTime();
      }
    }

    stats.avgApprovalTimeHours = approvedCount > 0
      ? totalApprovalTime / approvedCount / (1000 * 60 * 60)
      : 0;

    return stats;
  }
}
