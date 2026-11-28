import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { DataPolicy, PolicyType, PolicyStatus, PolicyScope } from '../entities/data-policy.entity';
import { DataClassification, ClassificationLevel, ClassificationCategory } from '../entities/data-classification.entity';
import { DataQualityRule, QualityRuleType, QualityRuleSeverity, QualityRuleStatus } from '../entities/data-quality-rule.entity';
import { DataLineage, LineageType } from '../entities/data-lineage.entity';
import { DataAccessRequest, AccessRequestType, AccessRequestStatus, AccessRequestUrgency } from '../entities/data-access-request.entity';
import { DataRetentionPolicy, RetentionAction, RetentionTrigger, RetentionPolicyStatus } from '../entities/data-retention-policy.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { DataClassificationService } from './data-classification.service';
import { DataQualityService } from './data-quality.service';
import { DataLineageService } from './data-lineage.service';
import { DataAccessService } from './data-access.service';
import { DataRetentionService } from './data-retention.service';
import { NotificationsModule } from '../../notifications/notifications.module';

export interface GovernanceDashboardData {
  policies: {
    total: number;
    byStatus: Record<PolicyStatus, number>;
    byType: Record<PolicyType, number>;
    pendingReview: number;
  };
  classifications: {
    total: number;
    byLevel: Record<ClassificationLevel, number>;
    byCategory: Record<ClassificationCategory, number>;
    piiCount: number;
  };
  qualityRules: {
    total: number;
    active: number;
    byType: Record<QualityRuleType, number>;
    recentFailures: number;
  };
  lineage: {
    total: number;
    byType: Record<LineageType, number>;
    validated: number;
  };
  accessRequests: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    overdue: number;
  };
  retentionPolicies: {
    total: number;
    active: number;
    lastRunSuccess: number;
    lastRunFailed: number;
  };
  complianceScore: number;
  recentActivity: Array<{
    type: string;
    description: string;
    timestamp: Date;
    entityId?: string;
  }>;
}

@Injectable()
export class DataGovernanceService {
  private readonly logger = new Logger(DataGovernanceService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(DataPolicy)
    private readonly policyRepo: Repository<DataPolicy>,
    @InjectRepository(DataClassification)
    private readonly classificationRepo: Repository<DataClassification>,
    @InjectRepository(DataQualityRule)
    private readonly qualityRuleRepo: Repository<DataQualityRule>,
    @InjectRepository(DataLineage)
    private readonly lineageRepo: Repository<DataLineage>,
    @InjectRepository(DataAccessRequest)
    private readonly accessRequestRepo: Repository<DataAccessRequest>,
    @InjectRepository(DataRetentionPolicy)
    private readonly retentionPolicyRepo: Repository<DataRetentionPolicy>,
    private readonly classificationService: DataClassificationService,
    private readonly qualityService: DataQualityService,
    private readonly lineageService: DataLineageService,
    private readonly accessService: DataAccessService,
    private readonly retentionService: DataRetentionService,
  ) {}

  async getDashboardData(organizationId: string): Promise<GovernanceDashboardData> {
    const [
      policies,
      classifications,
      qualityRules,
      lineage,
      accessRequests,
      retentionPolicies,
    ] = await Promise.all([
      this.getPoliciesStats(organizationId),
      this.getClassificationsStats(organizationId),
      this.getQualityRulesStats(organizationId),
      this.getLineageStats(organizationId),
      this.getAccessRequestsStats(organizationId),
      this.getRetentionPoliciesStats(organizationId),
    ]);

    return {
      policies,
      classifications,
      qualityRules,
      lineage,
      accessRequests,
      retentionPolicies,
      complianceScore: await this.calculateComplianceScore(organizationId),
      recentActivity: await this.getRecentActivity(organizationId),
    };
  }

  private async getPoliciesStats(organizationId: string) {
    const policies = await this.policyRepo.find({ where: { organization_id: organizationId } });

    const byStatus = policies.reduce((acc, p) => {
      acc[p.status] = (acc[p.status] || 0) + 1;
      return acc;
    }, {} as Record<PolicyStatus, number>);

    const byType = policies.reduce((acc, p) => {
      acc[p.type] = (acc[p.type] || 0) + 1;
      return acc;
    }, {} as Record<PolicyType, number>);

    const pendingReview = policies.filter(p => {
      if (!p.next_review_due_at) return false;
      return new Date(p.next_review_due_at) <= new Date();
    }).length;

    return {
      total: policies.length,
      byStatus,
      byType,
      pendingReview,
    };
  }

  private async getClassificationsStats(organizationId: string) {
    const classifications = await this.classificationRepo.find({
      where: { organization_id: organizationId, is_active: true },
    });

    const byLevel = classifications.reduce((acc, c) => {
      acc[c.level] = (acc[c.level] || 0) + 1;
      return acc;
    }, {} as Record<ClassificationLevel, number>);

    const byCategory = classifications.reduce((acc, c) => {
      acc[c.category] = (acc[c.category] || 0) + 1;
      return acc;
    }, {} as Record<ClassificationCategory, number>);

    const piiCount = classifications.filter(c => c.contains_pii).length;

    return {
      total: classifications.length,
      byLevel,
      byCategory,
      piiCount,
    };
  }

  private async getQualityRulesStats(organizationId: string) {
    const rules = await this.qualityRuleRepo.find({ where: { organization_id: organizationId } });

    const byType = rules.reduce((acc, r) => {
      acc[r.type] = (acc[r.type] || 0) + 1;
      return acc;
    }, {} as Record<QualityRuleType, number>);

    const recentFailures = rules.filter(r => r.consecutive_failures > 0).length;

    return {
      total: rules.length,
      active: rules.filter(r => r.status === QualityRuleStatus.ACTIVE).length,
      byType,
      recentFailures,
    };
  }

  private async getLineageStats(organizationId: string) {
    const lineage = await this.lineageRepo.find({ where: { organization_id: organizationId, is_active: true } });

    const byType = lineage.reduce((acc, l) => {
      acc[l.type] = (acc[l.type] || 0) + 1;
      return acc;
    }, {} as Record<LineageType, number>);

    const validated = lineage.filter(l => l.validated_by_id).length;

    return {
      total: lineage.length,
      byType,
      validated,
    };
  }

  private async getAccessRequestsStats(organizationId: string) {
    const requests = await this.accessRequestRepo.find({ where: { organization_id: organizationId } });

    const overdue = requests.filter(r => {
      if (r.status !== AccessRequestStatus.PENDING && r.status !== AccessRequestStatus.UNDER_REVIEW) return false;
      if (!r.requested_access_until) return false;
      return new Date(r.requested_access_until) < new Date();
    }).length;

    return {
      total: requests.length,
      pending: requests.filter(r => r.status === AccessRequestStatus.PENDING).length,
      approved: requests.filter(r => r.status === AccessRequestStatus.APPROVED).length,
      rejected: requests.filter(r => r.status === AccessRequestStatus.REJECTED).length,
      overdue,
    };
  }

  private async getRetentionPoliciesStats(organizationId: string) {
    const policies = await this.retentionPolicyRepo.find({ where: { organization_id: organizationId } });

    const lastRunSuccess = policies.filter(p => p.last_run_status === 'success').length;
    const lastRunFailed = policies.filter(p => p.last_run_status === 'failed').length;

    return {
      total: policies.length,
      active: policies.filter(p => p.status === RetentionPolicyStatus.ACTIVE).length,
      lastRunSuccess,
      lastRunFailed,
    };
  }

  private async calculateComplianceScore(organizationId: string): Promise<number> {
    // Calculate a weighted compliance score based on various factors
    let score = 100;

    // Check policies
    const policies = await this.policyRepo.find({ where: { organization_id: organizationId } });
    const outdatedPolicies = policies.filter(p => p.next_review_due_at && new Date(p.next_review_due_at) < new Date()).length;
    score -= outdatedPolicies * 2;

    // Check classifications
    const classifications = await this.classificationRepo.find({ where: { organization_id: organizationId, is_active: true } });
    const unreviewedClassifications = classifications.filter(c => c.next_review_due_at && new Date(c.next_review_due_at) < new Date()).length;
    score -= unreviewedClassifications * 1;

    // Check quality rules
    const qualityRules = await this.qualityRuleRepo.find({ where: { organization_id: organizationId } });
    const failingRules = qualityRules.filter(r => r.consecutive_failures > 0).length;
    score -= failingRules * 3;

    // Check access requests
    const accessRequests = await this.accessRequestRepo.find({ where: { organization_id: organizationId } });
    const overdueRequests = accessRequests.filter(r => {
      if (r.status !== AccessRequestStatus.PENDING && r.status !== AccessRequestStatus.UNDER_REVIEW) return false;
      if (!r.requested_access_until) return false;
      return new Date(r.requested_access_until) < new Date();
    }).length;
    score -= overdueRequests * 2;

    // Check retention policies
    const retentionPolicies = await this.retentionPolicyRepo.find({ where: { organization_id: organizationId } });
    const failedRetention = retentionPolicies.filter(p => p.last_run_status === 'failed').length;
    score -= failedRetention * 5;

    return Math.max(0, Math.min(100, score));
  }

  private async getRecentActivity(organizationId: string): Promise<Array<{ type: string; description: string; timestamp: Date; entityId?: string }>> {
    const activities: Array<{ type: string; description: string; timestamp: Date; entityId?: string }> = [];

    // Recent policy changes
    const recentPolicies = await this.policyRepo
      .createQueryBuilder('policy')
      .where('policy.organization_id = :orgId', { orgId: organizationId })
      .orderBy('policy.updated_at', 'DESC')
      .limit(5)
      .getMany();

    for (const policy of recentPolicies) {
      activities.push({
        type: 'policy',
        description: `Policy ${policy.policy_code} ${policy.status}`,
        timestamp: policy.updated_at,
        entityId: policy.id,
      });
    }

    // Recent access requests
    const recentRequests = await this.accessRequestRepo
      .createQueryBuilder('request')
      .where('request.organization_id = :orgId', { orgId: organizationId })
      .orderBy('request.updated_at', 'DESC')
      .limit(5)
      .getMany();

    for (const request of recentRequests) {
      activities.push({
        type: 'access_request',
        description: `Access request ${request.request_number} ${request.status}`,
        timestamp: request.updated_at,
        entityId: request.id,
      });
    }

    // Recent quality rule runs
    const recentQualityRuns = await this.qualityRuleRepo
      .createQueryBuilder('rule')
      .where('rule.organization_id = :orgId', { orgId: organizationId })
      .andWhere('rule.last_run_at IS NOT NULL')
      .orderBy('rule.last_run_at', 'DESC')
      .limit(5)
      .getMany();

    for (const rule of recentQualityRuns) {
      activities.push({
        type: 'quality_rule',
        description: `Quality rule ${rule.rule_code} ${rule.last_run_status}`,
        timestamp: rule.last_run_at || rule.updated_at,
        entityId: rule.id,
      });
    }

    return activities.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()).slice(0, 15);
  }

  // Policy operations
  async createPolicy(data: Partial<DataPolicy>): Promise<DataPolicy> {
    const policy = this.policyRepo.create(data);
    return this.policyRepo.save(policy);
  }

  async getPolicy(id: string): Promise<DataPolicy | null> {
    return this.policyRepo.findOne({ where: { id } });
  }

  async getPolicies(organizationId: string, filters?: { type?: PolicyType; status?: PolicyStatus; scope?: PolicyScope }): Promise<DataPolicy[]> {
    const query = this.policyRepo.createQueryBuilder('policy')
      .where('policy.organization_id = :orgId', { orgId: organizationId })
      .leftJoinAndSelect('policy.created_by', 'created_by')
      .leftJoinAndSelect('policy.approved_by', 'approved_by');

    if (filters?.type) query.andWhere('policy.type = :type', { type: filters.type });
    if (filters?.status) query.andWhere('policy.status = :status', { status: filters.status });
    if (filters?.scope) query.andWhere('policy.scope = :scope', { scope: filters.scope });

    return query.orderBy('policy.created_at', 'DESC').getMany();
  }

  async updatePolicy(id: string, data: Partial<DataPolicy>): Promise<DataPolicy | null> {
    await this.policyRepo.update(id, data);
    return this.policyRepo.findOne({ where: { id } });
  }

  async approvePolicy(id: string, approverId: string): Promise<DataPolicy | null> {
    const policy = await this.getPolicy(id);
    if (!policy) return null;

    policy.status = PolicyStatus.ACTIVE;
    policy.approved_by_id = approverId;
    policy.approved_at = new Date();
    policy.next_review_due_at = new Date(Date.now() + policy.review_frequency_days * 24 * 60 * 60 * 1000);
    return this.policyRepo.save(policy);
  }

  async evaluatePolicy(organizationId: string, context: Record<string, any>): Promise<{
    applicablePolicies: DataPolicy[];
    decisions: Array<{ policyId: string; action: string; parameters: Record<string, any> }>;
  }> {
    const policies = await this.policyRepo.find({
      where: { organization_id: organizationId, status: PolicyStatus.ACTIVE },
    });

    const applicablePolicies: DataPolicy[] = [];
    const decisions: Array<{ policyId: string; action: string; parameters: Record<string, any> }> = [];

    for (const policy of policies) {
      // Check scope
      let inScope = false;
      switch (policy.scope) {
        case PolicyScope.ORGANIZATION:
          inScope = true;
          break;
        case PolicyScope.SYSTEM:
          inScope = policy.scope_value === context.system;
          break;
        case PolicyScope.DATASET:
          inScope = policy.scope_value === context.dataset;
          break;
        case PolicyScope.FIELD:
          inScope = policy.scope_value === context.field;
          break;
        case PolicyScope.USER_ROLE:
          inScope = (context.userRoles || []).includes(policy.scope_value);
          break;
        case PolicyScope.GEOGRAPHIC:
          inScope = policy.scope_value === context.region;
          break;
      }

      if (!inScope) continue;

      // Check date range
      if (policy.effective_from && new Date(policy.effective_from) > new Date()) continue;
      if (policy.effective_until && new Date(policy.effective_until) < new Date()) continue;

      // Check conditions
      if (policy.policy_rules?.conditions) {
        const conditionsMet = policy.policy_rules.conditions.every(condition => {
          const fieldValue = context[condition.field];
          return this.evaluateCondition(fieldValue, condition.operator, condition.value);
        });

        if (!conditionsMet) continue;
      }

      applicablePolicies.push(policy);

      // Apply actions
      for (const action of policy.policy_rules.actions) {
        decisions.push({
          policyId: policy.id,
          action: action.type,
          parameters: action.parameters,
        });
      }
    }

    return { applicablePolicies, decisions };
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

  // Delegate to specialized services
  async classifyData(data: any) {
    return this.classificationService.classifyData(data);
  }

  async runQualityRule(ruleId: string) {
    return this.qualityService.runQualityRule(ruleId);
  }

  async getLineage(entityId: string) {
    return this.lineageService.getLineage(entityId);
  }

  async requestAccess(data: Partial<DataAccessRequest>) {
    return this.accessService.requestAccess(data);
  }

  async processAccessRequest(requestId: string, decision: 'approve' | 'reject', approverId: string, conditions?: any) {
    return this.accessService.processRequest(requestId, decision, approverId, conditions);
  }

  async executeRetentionPolicy(policyId: string) {
    return this.retentionService.executePolicy(policyId);
  }
}
