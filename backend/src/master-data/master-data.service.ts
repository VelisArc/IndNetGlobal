import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  MasterRecord,
  EntityType,
  RecordStatus,
  ChangeType,
  MasterRecordHistory,
  MasterRecordMatch,
  MatchStatus,
  Hierarchy,
  HierarchyType,
  HierarchyNode,
  DataQualityRule,
  DataQualityRuleType,
  DataQualitySeverity,
  DataQualityResult,
  Stewardship,
  StewardshipRole,
  StewardshipStatus,
  Workflow,
  WorkflowStatus,
  WorkflowInstance,
  WorkflowInstanceStatus,
} from './entities/master-data.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService as NotificationsService } from '../notifications/services/notification.service';

export interface CreateMasterRecordDto {
  entity_type: EntityType;
  code: string;
  name: string;
  description?: string;
  source_system?: string;
  source_id?: string;
  attributes?: Record<string, any>;
  classifications?: Record<string, any>;
  relationships?: Record<string, any>;
  hierarchies?: Record<string, any>;
  steward_id?: string;
  effective_date?: Date;
  expiration_date?: Date;
}

export interface CreateHierarchyDto {
  code: string;
  name: string;
  description?: string;
  hierarchy_type: HierarchyType;
  configuration?: Record<string, any>;
  owner_id?: string;
}

export interface CreateDataQualityRuleDto {
  code: string;
  name: string;
  description?: string;
  entity_type: EntityType;
  rule_type: DataQualityRuleType;
  severity?: DataQualitySeverity;
  condition: Record<string, any>;
  parameters?: Record<string, any>;
  remediation?: Record<string, any>;
}

export interface CreateStewardshipDto {
  entity_type: EntityType;
  hierarchy_id?: string;
  role: StewardshipRole;
  steward_id: string;
  responsibilities?: Record<string, any>;
  scope?: Record<string, any>;
  delegated_from_id?: string;
  effective_date?: Date;
  expiration_date?: Date;
}

export interface CreateWorkflowDto {
  code: string;
  name: string;
  description?: string;
  entity_type: EntityType;
  steps: Record<string, any>;
  rules?: Record<string, any>;
}

@Injectable()
export class MasterDataService {
  private readonly logger = new Logger(MasterDataService.name);

  constructor(
    @InjectRepository(MasterRecord)
    private readonly recordRepo: Repository<MasterRecord>,
    @InjectRepository(MasterRecordHistory)
    private readonly historyRepo: Repository<MasterRecordHistory>,
    @InjectRepository(MasterRecordMatch)
    private readonly matchRepo: Repository<MasterRecordMatch>,
    @InjectRepository(Hierarchy)
    private readonly hierarchyRepo: Repository<Hierarchy>,
    @InjectRepository(HierarchyNode)
    private readonly nodeRepo: Repository<HierarchyNode>,
    @InjectRepository(DataQualityRule)
    private readonly dqRuleRepo: Repository<DataQualityRule>,
    @InjectRepository(DataQualityResult)
    private readonly dqResultRepo: Repository<DataQualityResult>,
    @InjectRepository(Stewardship)
    private readonly stewardshipRepo: Repository<Stewardship>,
    @InjectRepository(Workflow)
    private readonly workflowRepo: Repository<Workflow>,
    @InjectRepository(WorkflowInstance)
    private readonly workflowInstanceRepo: Repository<WorkflowInstance>,
    @InjectRepository(Organization)
    private readonly organizationRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // ==================== MASTER RECORDS ====================

  async createMasterRecord(organizationId: string, userId: string, dto: CreateMasterRecordDto): Promise<MasterRecord> {
    const organization = await this.organizationRepo.findOne({ where: { id: organizationId } });
    if (!organization) throw new NotFoundException('Organization not found');

    // Check for duplicate code
    const existing = await this.recordRepo.findOne({
      where: { code: dto.code, entity_type: dto.entity_type, organization_id: organizationId },
    });
    if (existing) throw new BadRequestException('Record with this code already exists for this entity type');

    // Check for duplicate source system/id
    if (dto.source_system && dto.source_id) {
      const existingSource = await this.recordRepo.findOne({
        where: { source_system: dto.source_system, source_id: dto.source_id, organization_id: organizationId },
      });
      if (existingSource) throw new BadRequestException('Record with this source system and ID already exists');
    }

    // Validate steward
    if (dto.steward_id) {
      const steward = await this.userRepo.findOne({ where: { id: dto.steward_id } });
      if (!steward) throw new NotFoundException('Steward not found');
    }

    const record = this.recordRepo.create({
      ...dto,
      organization_id: organizationId,
    });

    const saved = await this.recordRepo.save(record);

    // Create history entry
    await this.createHistory(saved.id, organizationId, userId, ChangeType.CREATE, null, saved, 'Initial creation');

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'CREATE',
      resource_type: 'MasterRecord',
      resource_id: saved.id,
      metadata: { new_values: saved },
    });

    this.eventEmitter.emit('mdm.record.created', { record: saved, userId, organizationId });

    return saved;
  }

  async getMasterRecord(organizationId: string, id: string): Promise<MasterRecord> {
    const record = await this.recordRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['golden_record', 'duplicate_records', 'steward', 'approved_by', 'history', 'matches'],
    });
    if (!record) throw new NotFoundException('Master record not found');
    return record;
  }

  async getMasterRecords(
    organizationId: string,
    filters: {
      entity_type?: EntityType;
      status?: RecordStatus;
      steward_id?: string;
      source_system?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: MasterRecord[]; total: number; page: number; limit: number }> {
    const { entity_type, status, steward_id, source_system, page = 1, limit = 50 } = filters;

    const query = this.recordRepo.createQueryBuilder('mr')
      .where('mr.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('mr.steward', 'steward')
      .leftJoinAndSelect('mr.golden_record', 'golden_record');

    if (entity_type) query.andWhere('mr.entity_type = :entity_type', { entity_type });
    if (status) query.andWhere('mr.status = :status', { status });
    if (steward_id) query.andWhere('mr.steward_id = :steward_id', { steward_id });
    if (source_system) query.andWhere('mr.source_system = :source_system', { source_system });

    query.orderBy('mr.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total, page, limit };
  }

  async updateMasterRecord(
    organizationId: string,
    id: string,
    userId: string,
    dto: Partial<CreateMasterRecordDto>,
    changeReason?: string,
  ): Promise<MasterRecord> {
    const record = await this.getMasterRecord(organizationId, id);
    const oldValues = { ...record };

    Object.assign(record, dto);
    const saved = await this.recordRepo.save(record);

    // Create history entry
    await this.createHistory(id, organizationId, userId, ChangeType.UPDATE, oldValues, saved, changeReason);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'UPDATE',
      resource_type: 'MasterRecord',
      resource_id: id,
      metadata: { old_values: oldValues, new_values: saved },
    });

    this.eventEmitter.emit('mdm.record.updated', { record: saved, userId, organizationId });

    return saved;
  }

  private async createHistory(
    recordId: string,
    organizationId: string,
    userId: string,
    changeType: ChangeType,
    oldValues: any,
    newValues: any,
    reason?: string,
  ): Promise<MasterRecordHistory> {
    const history = this.historyRepo.create({
      record_id: recordId,
      change_type: changeType,
      old_values: oldValues,
      new_values: newValues,
      change_reason: reason,
      changed_by_id: userId,
      change_date: new Date(),
      organization_id: organizationId,
    });
    return this.historyRepo.save(history);
  }

  async findPotentialDuplicates(
    organizationId: string,
    entityType: EntityType,
    threshold: number = 80,
  ): Promise<MasterRecordMatch[]> {
    const records = await this.recordRepo.find({
      where: { entity_type: entityType, organization_id: organizationId, status: RecordStatus.ACTIVE },
    });

    const matches: MasterRecordMatch[] = [];

    for (let i = 0; i < records.length; i++) {
      for (let j = i + 1; j < records.length; j++) {
        const score = this.calculateSimilarity(records[i], records[j]);
        if (score >= threshold) {
          const existing = await this.matchRepo.findOne({
            where: [
              { record_id: records[i].id, matched_record_id: records[j].id, organization_id: organizationId },
              { record_id: records[j].id, matched_record_id: records[i].id, organization_id: organizationId },
            ],
          });

          if (!existing) {
            const match = this.matchRepo.create({
              record_id: records[i].id,
              matched_record_id: records[j].id,
              match_score: score,
              match_status: MatchStatus.POTENTIAL,
              match_details: { algorithm: 'fuzzy_match' },
              attribute_scores: this.getAttributeScores(records[i], records[j]),
              organization_id: organizationId,
            });
            matches.push(match);
          }
        }
      }
    }

    if (matches.length > 0) {
      await this.matchRepo.save(matches);
    }

    return matches;
  }

  private calculateSimilarity(record1: MasterRecord, record2: MasterRecord): number {
    // Simple similarity calculation - in production would use more sophisticated algorithms
    let score = 0;
    let factors = 0;

    // Name similarity
    if (record1.name && record2.name) {
      score += this.stringSimilarity(record1.name.toLowerCase(), record2.name.toLowerCase()) * 40;
      factors += 40;
    }

    // Code similarity
    if (record1.code && record2.code) {
      score += this.stringSimilarity(record1.code.toLowerCase(), record2.code.toLowerCase()) * 30;
      factors += 30;
    }

    // Attribute similarity
    if (record1.attributes && record2.attributes) {
      const attrScore = this.objectSimilarity(record1.attributes, record2.attributes);
      score += attrScore * 30;
      factors += 30;
    }

    return factors > 0 ? Math.round(score / factors * 100) / 100 : 0;
  }

  private stringSimilarity(str1: string, str2: string): number {
    // Simple Levenshtein-like similarity
    if (str1 === str2) return 1;
    if (!str1 || !str2) return 0;
    const longer = str1.length > str2.length ? str1 : str2;
    const shorter = str1.length > str2.length ? str2 : str1;
    const longerLength = longer.length;
    if (longerLength === 0) return 1;
    const editDistance = this.levenshteinDistance(longer, shorter);
    return (longerLength - editDistance) / longerLength;
  }

  private levenshteinDistance(str1: string, str2: string): number {
    const matrix = [];
    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }
    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1,
          );
        }
      }
    }
    return matrix[str2.length][str1.length];
  }

  private objectSimilarity(obj1: Record<string, any>, obj2: Record<string, any>): number {
    const keys1 = Object.keys(obj1);
    const keys2 = Object.keys(obj2);
    const allKeys = new Set([...keys1, ...keys2]);
    let matches = 0;
    for (const key of allKeys) {
      if (obj1[key] === obj2[key]) matches++;
    }
    return allKeys.size > 0 ? matches / allKeys.size : 1;
  }

  private getAttributeScores(record1: MasterRecord, record2: MasterRecord): Record<string, any> {
    const scores: Record<string, any> = {};
    if (record1.name && record2.name) {
      scores.name = this.stringSimilarity(record1.name.toLowerCase(), record2.name.toLowerCase()) * 100;
    }
    if (record1.code && record2.code) {
      scores.code = this.stringSimilarity(record1.code.toLowerCase(), record2.code.toLowerCase()) * 100;
    }
    return scores;
  }

  async confirmMatch(organizationId: string, matchId: string, userId: string, action: 'CONFIRM' | 'REJECT'): Promise<MasterRecordMatch> {
    const match = await this.matchRepo.findOne({
      where: { id: matchId, organization_id: organizationId },
      relations: ['record', 'matched_record'],
    });
    if (!match) throw new NotFoundException('Match not found');

    match.match_status = action === 'CONFIRM' ? MatchStatus.CONFIRMED : MatchStatus.REJECTED;
    match.reviewed_by_id = userId;
    match.reviewed_at = new Date();

    const saved = await this.matchRepo.save(match);

    if (action === 'CONFIRM') {
      // Merge records - mark one as duplicate of the other
      match.record.golden_record_id = match.matched_record_id;
      match.record.status = RecordStatus.MERGED;
      await this.recordRepo.save(match.record);

      // Create history
      await this.createHistory(match.record.id, organizationId, userId, ChangeType.MERGE, match.record, match.matched_record, 'Merged via duplicate detection');
    }

    return saved;
  }

  // ==================== HIERARCHIES ====================

  async createHierarchy(organizationId: string, userId: string, dto: CreateHierarchyDto): Promise<Hierarchy> {
    const existing = await this.hierarchyRepo.findOne({
      where: { code: dto.code, organization_id: organizationId },
    });
    if (existing) throw new BadRequestException('Hierarchy with this code already exists');

    const hierarchy = this.hierarchyRepo.create({
      ...dto,
      owner_id: dto.owner_id || userId,
      organization_id: organizationId,
    });

    return this.hierarchyRepo.save(hierarchy);
  }

  async getHierarchy(organizationId: string, id: string): Promise<Hierarchy> {
    const hierarchy = await this.hierarchyRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['root_node', 'nodes', 'nodes.child_nodes', 'owner'],
    });
    if (!hierarchy) throw new NotFoundException('Hierarchy not found');
    return hierarchy;
  }

  async getHierarchies(organizationId: string, hierarchyType?: HierarchyType): Promise<Hierarchy[]> {
    const query = this.hierarchyRepo.createQueryBuilder('h')
      .where('h.organization_id = :organizationId', { organizationId })
      .andWhere('h.is_active = true')
      .leftJoinAndSelect('h.owner', 'owner');
    if (hierarchyType) query.andWhere('h.hierarchy_type = :hierarchyType', { hierarchyType });
    return query.orderBy('h.name', 'ASC').getMany();
  }

  async addHierarchyNode(organizationId: string, hierarchyId: string, userId: string, dto: {
    parent_node_id?: string;
    master_record_id?: string;
    level?: number;
    sort_order?: number;
    properties?: Record<string, any>;
  }): Promise<HierarchyNode> {
    const hierarchy = await this.getHierarchy(organizationId, hierarchyId);

    let level = dto.level || 0;
    if (dto.parent_node_id) {
      const parent = await this.nodeRepo.findOne({ where: { id: dto.parent_node_id, hierarchy_id: hierarchyId } });
      if (parent) level = parent.level + 1;
    }

    const node = this.nodeRepo.create({
      hierarchy_id: hierarchyId,
      parent_node_id: dto.parent_node_id,
      master_record_id: dto.master_record_id,
      level,
      sort_order: dto.sort_order || 0,
      properties: dto.properties,
      organization_id: organizationId,
    });

    return this.nodeRepo.save(node);
  }

  // ==================== DATA QUALITY ====================

  async createDataQualityRule(organizationId: string, userId: string, dto: CreateDataQualityRuleDto): Promise<DataQualityRule> {
    const existing = await this.dqRuleRepo.findOne({
      where: { code: dto.code, organization_id: organizationId },
    });
    if (existing) throw new BadRequestException('Rule with this code already exists');

    const rule = this.dqRuleRepo.create({
      ...dto,
      severity: dto.severity || DataQualitySeverity.ERROR,
      created_by_id: userId,
      organization_id: organizationId,
    });

    return this.dqRuleRepo.save(rule);
  }

  async getDataQualityRules(organizationId: string, entityType?: EntityType): Promise<DataQualityRule[]> {
    const query = this.dqRuleRepo.createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId })
      .andWhere('r.is_active = true')
      .leftJoinAndSelect('r.created_by', 'created_by')
      .leftJoinAndSelect('r.approved_by', 'approved_by');
    if (entityType) query.andWhere('r.entity_type = :entityType', { entityType });
    return query.orderBy('r.name', 'ASC').getMany();
  }

  async runDataQualityChecks(organizationId: string, userId: string, entityType: EntityType, date: Date = new Date()): Promise<DataQualityResult[]> {
    const rules = await this.getDataQualityRules(organizationId, entityType);
    const results: DataQualityResult[] = [];

    for (const rule of rules) {
      const records = await this.recordRepo.find({
        where: { entity_type: entityType, organization_id: organizationId, status: RecordStatus.ACTIVE },
      });

      let passed = 0;
      let failed = 0;
      const failedIds: string[] = [];

      for (const record of records) {
        const passes = this.evaluateRule(record, rule);
        if (passes) {
          passed++;
        } else {
          failed++;
          failedIds.push(record.id);
        }
      }

      const result = this.dqResultRepo.create({
        rule_id: rule.id,
        entity_type: entityType,
        run_date: date,
        total_records: records.length,
        passed_records: passed,
        failed_records: failed,
        pass_rate: records.length > 0 ? (passed / records.length) * 100 : 100,
        failed_record_ids: failedIds,
        failure_details: { rule_code: rule.code, rule_name: rule.name },
        organization_id: organizationId,
      });

      results.push(await this.dqResultRepo.save(result));
    }

    return results;
  }

  private evaluateRule(record: MasterRecord, rule: DataQualityRule): boolean {
    // Simple rule evaluation - in production would use a rule engine
    const condition = rule.condition;
    if (!condition) return true;

    // Check completeness
    if (rule.rule_type === DataQualityRuleType.COMPLETENESS) {
      const requiredFields = condition.required_fields || [];
      for (const field of requiredFields) {
        const value = this.getNestedValue(record.attributes || {}, field);
        if (!value) return false;
      }
      return true;
    }

    // Check validity
    if (rule.rule_type === DataQualityRuleType.VALIDITY) {
      const validations = condition.validations || {};
      for (const [field, validation] of Object.entries(validations)) {
        const value = this.getNestedValue(record.attributes || {}, field);
        if (value && !this.validateValue(value, validation as Record<string, any>)) return false;
      }
      return true;
    }

    return true;
  }

  private getNestedValue(obj: Record<string, any>, path: string): any {
    return path.split('.').reduce((o, k) => (o || {})[k], obj);
  }

  private validateValue(value: any, validation: Record<string, any>): boolean {
    if (validation.type === 'string' && typeof value !== 'string') return false;
    if (validation.type === 'number' && typeof value !== 'number') return false;
    if (validation.min_length && value.length < validation.min_length) return false;
    if (validation.max_length && value.length > validation.max_length) return false;
    if (validation.pattern && !new RegExp(validation.pattern).test(value)) return false;
    if (validation.enum && !validation.enum.includes(value)) return false;
    return true;
  }

  async getDataQualityResults(organizationId: string, entityType?: EntityType, dateFrom?: Date, dateTo?: Date): Promise<DataQualityResult[]> {
    const query = this.dqResultRepo.createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('r.rule', 'rule');
    if (entityType) query.andWhere('r.entity_type = :entityType', { entityType });
    if (dateFrom) query.andWhere('r.run_date >= :dateFrom', { dateFrom });
    if (dateTo) query.andWhere('r.run_date <= :dateTo', { dateTo });
    return query.orderBy('r.run_date', 'DESC').getMany();
  }

  // ==================== STEWARDSHIP ====================

  async createStewardship(organizationId: string, userId: string, dto: CreateStewardshipDto): Promise<Stewardship> {
    const steward = await this.userRepo.findOne({ where: { id: dto.steward_id } });
    if (!steward) throw new NotFoundException('Steward not found');

    if (dto.delegated_from_id) {
      const delegated = await this.userRepo.findOne({ where: { id: dto.delegated_from_id } });
      if (!delegated) throw new NotFoundException('Delegated from user not found');
    }

    const stewardship = this.stewardshipRepo.create({
      ...dto,
      organization_id: organizationId,
    });

    return this.stewardshipRepo.save(stewardship);
  }

  async getStewardships(organizationId: string, entityType?: EntityType, stewardId?: string): Promise<Stewardship[]> {
    const query = this.stewardshipRepo.createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId })
      .andWhere('s.status = :status', { status: StewardshipStatus.ACTIVE })
      .leftJoinAndSelect('s.steward', 'steward')
      .leftJoinAndSelect('s.hierarchy', 'hierarchy')
      .leftJoinAndSelect('s.delegated_from', 'delegated_from');
    if (entityType) query.andWhere('s.entity_type = :entityType', { entityType });
    if (stewardId) query.andWhere('s.steward_id = :stewardId', { stewardId });
    return query.orderBy('s.entity_type', 'ASC').getMany();
  }

  // ==================== WORKFLOWS ====================

  async createWorkflow(organizationId: string, userId: string, dto: CreateWorkflowDto): Promise<Workflow> {
    const existing = await this.workflowRepo.findOne({
      where: { code: dto.code, organization_id: organizationId },
    });
    if (existing) throw new BadRequestException('Workflow with this code already exists');

    const workflow = this.workflowRepo.create({
      ...dto,
      created_by_id: userId,
      organization_id: organizationId,
    });

    return this.workflowRepo.save(workflow);
  }

  async getWorkflow(organizationId: string, id: string): Promise<Workflow> {
    const workflow = await this.workflowRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['instances'],
    });
    if (!workflow) throw new NotFoundException('Workflow not found');
    return workflow;
  }

  async startWorkflow(organizationId: string, userId: string, workflowId: string, recordId: string, formData?: Record<string, any>): Promise<WorkflowInstance> {
    const workflow = await this.getWorkflow(organizationId, workflowId);
    if (workflow.status !== WorkflowStatus.ACTIVE) {
      throw new BadRequestException('Workflow is not active');
    }

    const firstStep = workflow.steps?.[0];
    if (!firstStep) throw new BadRequestException('Workflow has no steps');

    const instance = this.workflowInstanceRepo.create({
      workflow_id: workflowId,
      record_id: recordId,
      status: WorkflowInstanceStatus.IN_PROGRESS,
      current_step: 0,
      current_assignee_id: firstStep.assignee_id || userId,
      form_data: formData,
      started_at: new Date(),
      step_history: [{ step: 0, action: 'STARTED', user_id: userId, timestamp: new Date() }],
      organization_id: organizationId,
    });

    const saved = await this.workflowInstanceRepo.save(instance);

    // Notify assignee
    if (firstStep.assignee_id) {
      await this.notificationsService.sendInApp(firstStep.assignee_id, {
        title: 'Workflow Task Assigned',
        body: `Workflow "${workflow.name}" requires your action`,
        type: 'info',
        metadata: { resource_type: 'WorkflowInstance', resource_id: saved.id },
      });
    }

    return saved;
  }

  async processWorkflowStep(
    organizationId: string,
    instanceId: string,
    userId: string,
    action: 'APPROVE' | 'REJECT' | 'RETURN',
    comments?: string,
  ): Promise<WorkflowInstance> {
    const instance = await this.workflowInstanceRepo.findOne({
      where: { id: instanceId, organization_id: organizationId },
      relations: ['workflow'],
    });
    if (!instance) throw new NotFoundException('Workflow instance not found');

    if (instance.current_assignee_id !== userId) {
      throw new BadRequestException('You are not the current assignee');
    }

    const workflow = instance.workflow;
    const steps = workflow.steps || [];
    const currentStep = steps[instance.current_step];

    instance.step_history.push({
      step: instance.current_step,
      action,
      user_id: userId,
      comments,
      timestamp: new Date(),
    });

    if (action === 'APPROVE') {
      if (instance.current_step + 1 >= steps.length) {
        instance.status = WorkflowInstanceStatus.APPROVED;
        instance.completed_at = new Date();
      } else {
        instance.current_step++;
        instance.current_assignee_id = steps[instance.current_step].assignee_id || userId;
      }
    } else if (action === 'REJECT') {
      instance.status = WorkflowInstanceStatus.REJECTED;
      instance.completed_at = new Date();
    } else if (action === 'RETURN') {
      if (instance.current_step > 0) {
        instance.current_step--;
        instance.current_assignee_id = steps[instance.current_step].assignee_id || userId;
      }
    }

    const saved = await this.workflowInstanceRepo.save(instance);

    // Notify next assignee
    if (action === 'APPROVE' && instance.status === WorkflowInstanceStatus.IN_PROGRESS) {
      const nextStep = steps[instance.current_step];
      if (nextStep.assignee_id) {
        await this.notificationsService.sendInApp(nextStep.assignee_id, {
          title: 'Workflow Task Assigned',
          body: `Workflow "${workflow.name}" requires your action`,
          type: 'info',
          metadata: { resource_type: 'WorkflowInstance', resource_id: saved.id },
        });
      }
    }

    return saved;
  }
}
