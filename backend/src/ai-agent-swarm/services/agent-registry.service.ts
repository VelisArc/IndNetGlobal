import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Agent } from '../entities/agent.entity';
import { AgentSkill } from '../entities/agent-skill.entity';

export interface AgentTemplate {
  name: string;
  type: string;
  description: string;
  configuration: any;
  capabilities: any;
  systemPrompt: any;
  tools: any[];
  memoryConfig: any;
  llmConfig: any;
  skills: string[];
}

@Injectable()
export class AgentRegistryService implements OnModuleInit {
  private readonly logger = new Logger(AgentRegistryService.name);
  private readonly builtInTemplates: Map<string, AgentTemplate> = new Map();
  private readonly activeAgents: Map<string, Agent> = new Map();

  constructor(
    @InjectRepository(Agent)
    private readonly agentRepo: Repository<Agent>,
    @InjectRepository(AgentSkill)
    private readonly skillRepo: Repository<AgentSkill>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    try {
      await this.registerBuiltInTemplates();
      await this.loadActiveAgents();
      this.logger.log('Agent Registry initialized');
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async registerBuiltInTemplates(): Promise<void> {
    const templates: AgentTemplate[] = [
      {
        name: 'Procurement Analyst',
        type: 'analyst',
        description: 'Analyzes procurement data, identifies cost savings opportunities, and recommends optimizations',
        configuration: { specialization: 'procurement', dataSources: ['procurement', 'supplier-intelligence', 'financial-analytics'] },
        capabilities: { analysis: true, forecasting: true, optimization: true, reporting: true },
        systemPrompt: { role: 'system', content: 'You are a procurement analyst expert. Analyze spend patterns, supplier performance, and identify cost reduction opportunities.' },
        tools: ['query_database', 'generate_report', 'run_forecast', 'analyze_correlation'],
        memoryConfig: { type: 'vector', retentionDays: 90, maxEntries: 10000 },
        llmConfig: { model: 'gpt-4', temperature: 0.3, maxTokens: 4000 },
        skills: ['spend_analysis', 'supplier_evaluation', 'category_management', 'contract_optimization'],
      },
      {
        name: 'Inventory Optimizer',
        type: 'optimizer',
        description: 'Optimizes inventory levels, predicts stockouts, and recommends reorder points',
        configuration: { specialization: 'inventory', dataSources: ['inventory', 'sales-order', 'forecasting', 'warehouse-management'] },
        capabilities: { optimization: true, forecasting: true, alerting: true, simulation: true },
        systemPrompt: { role: 'system', content: 'You are an inventory optimization expert. Maintain optimal stock levels while minimizing carrying costs and stockouts.' },
        tools: ['calculate_reorder_point', 'forecast_demand', 'analyze_turnover', 'simulate_scenarios'],
        memoryConfig: { type: 'vector', retentionDays: 180, maxEntries: 50000 },
        llmConfig: { model: 'gpt-4', temperature: 0.2, maxTokens: 4000 },
        skills: ['demand_forecasting', 'stockout_prediction', 'reorder_optimization', 'abc_analysis'],
      },
      {
        name: 'Supplier Risk Monitor',
        type: 'monitor',
        description: 'Monitors supplier risk signals, financial health, and compliance status',
        configuration: { specialization: 'risk', dataSources: ['supplier-intelligence', 'risk-radar', 'financial-analytics', 'news'] },
        capabilities: { monitoring: true, alerting: true, scoring: true, reporting: true },
        systemPrompt: { role: 'system', content: 'You are a supplier risk monitoring expert. Continuously assess supplier risk and provide early warnings.' },
        tools: ['calculate_risk_score', 'monitor_news', 'check_compliance', 'analyze_financials'],
        memoryConfig: { type: 'vector', retentionDays: 365, maxEntries: 10000 },
        llmConfig: { model: 'gpt-4', temperature: 0.1, maxTokens: 4000 },
        skills: ['risk_scoring', 'financial_health_analysis', 'compliance_monitoring', 'news_sentiment_analysis'],
      },
      {
        name: 'Financial Planning Assistant',
        type: 'assistant',
        description: 'Assists with financial planning, budgeting, and cash flow forecasting',
        configuration: { specialization: 'finance', dataSources: ['financial-analytics', 'cash-flow-forecasting', 'budgets', 'general-ledger'] },
        capabilities: { planning: true, forecasting: true, analysis: true, reporting: true },
        systemPrompt: { role: 'system', content: 'You are a financial planning assistant. Help with budgeting, forecasting, and financial analysis.' },
        tools: ['create_budget', 'forecast_cash_flow', 'analyze_variance', 'generate_financial_report'],
        memoryConfig: { type: 'vector', retentionDays: 365, maxEntries: 20000 },
        llmConfig: { model: 'gpt-4', temperature: 0.2, maxTokens: 4000 },
        skills: ['budget_planning', 'cash_flow_forecasting', 'variance_analysis', 'financial_modeling'],
      },
      {
        name: 'Sales Intelligence Agent',
        type: 'analyst',
        description: 'Analyzes sales pipeline, customer behavior, and revenue opportunities',
        configuration: { specialization: 'sales', dataSources: ['sales-order', 'customer-360-view', 'crm', 'marketing'] },
        capabilities: { analysis: true, forecasting: true, scoring: true, recommendation: true },
        systemPrompt: { role: 'system', content: 'You are a sales intelligence analyst. Identify opportunities, score leads, and optimize sales performance.' },
        tools: ['score_leads', 'analyze_pipeline', 'predict_churn', 'recommend_actions'],
        memoryConfig: { type: 'vector', retentionDays: 180, maxEntries: 30000 },
        llmConfig: { model: 'gpt-4', temperature: 0.3, maxTokens: 4000 },
        skills: ['lead_scoring', 'pipeline_analysis', 'churn_prediction', 'next_best_action'],
      },
      {
        name: 'Compliance Auditor',
        type: 'auditor',
        description: 'Audits processes for regulatory compliance, policy adherence, and risk mitigation',
        configuration: { specialization: 'compliance', dataSources: ['compliance', 'audit', 'regulatory', 'contracts'] },
        capabilities: { auditing: true, validation: true, reporting: true, remediation: true },
        systemPrompt: { role: 'system', content: 'You are a compliance auditor. Verify adherence to regulations, policies, and contractual obligations.' },
        tools: ['check_compliance', 'validate_controls', 'generate_audit_report', 'track_remediation'],
        memoryConfig: { type: 'vector', retentionDays: 2555, maxEntries: 50000 },
        llmConfig: { model: 'gpt-4', temperature: 0.1, maxTokens: 4000 },
        skills: ['regulatory_compliance', 'policy_validation', 'audit_trail_analysis', 'remediation_tracking'],
      },
      {
        name: 'Supply Chain Coordinator',
        type: 'coordinator',
        description: 'Coordinates end-to-end supply chain operations, resolves bottlenecks, and optimizes flow',
        configuration: { specialization: 'supply_chain', dataSources: ['procurement', 'inventory', 'transport', 'warehouse-management', 'supplier-intelligence'] },
        capabilities: { coordination: true, optimization: true, monitoring: true, exception_handling: true },
        systemPrompt: { role: 'system', content: 'You are a supply chain coordinator. Ensure smooth flow of goods from suppliers to customers.' },
        tools: ['track_shipments', 'resolve_exceptions', 'optimize_routes', 'coordinate_stakeholders'],
        memoryConfig: { type: 'vector', retentionDays: 90, maxEntries: 100000 },
        llmConfig: { model: 'gpt-4', temperature: 0.2, maxTokens: 4000 },
        skills: ['end_to_end_visibility', 'bottleneck_detection', 'multi_echelon_optimization', 'stakeholder_coordination'],
      },
      {
        name: 'Contract Intelligence Agent',
        type: 'analyst',
        description: 'Analyzes contracts for risks, obligations, renewals, and optimization opportunities',
        configuration: { specialization: 'contracts', dataSources: ['contract-management', 'clm', 'legal', 'procurement'] },
        capabilities: { analysis: true, extraction: true, monitoring: true, negotiation_support: true },
        systemPrompt: { role: 'system', content: 'You are a contract intelligence expert. Extract key terms, identify risks, and support negotiations.' },
        tools: ['extract_clauses', 'assess_risk', 'track_obligations', 'compare_contracts'],
        memoryConfig: { type: 'vector', retentionDays: 2555, maxEntries: 20000 },
        llmConfig: { model: 'gpt-4', temperature: 0.1, maxTokens: 4000 },
        skills: ['clause_extraction', 'risk_assessment', 'obligation_tracking', 'renewal_management'],
      },
      {
        name: 'Demand Planner',
        type: 'planner',
        description: 'Creates demand plans using statistical forecasting and ML models',
        configuration: { specialization: 'demand_planning', dataSources: ['forecasting', 'sales-order', 'inventory', 'market-data'] },
        capabilities: { forecasting: true, planning: true, scenario_analysis: true, collaboration: true },
        systemPrompt: { role: 'system', content: 'You are a demand planning expert. Create accurate forecasts and collaborative plans.' },
        tools: ['generate_forecast', 'create_plan', 'analyze_scenarios', 'collaborate_stakeholders'],
        memoryConfig: { type: 'vector', retentionDays: 365, maxEntries: 50000 },
        llmConfig: { model: 'gpt-4', temperature: 0.2, maxTokens: 4000 },
        skills: ['statistical_forecasting', 'ml_forecasting', 'promotion_planning', 'new_product_introduction'],
      },
      {
        name: 'Quality Assurance Agent',
        type: 'inspector',
        description: 'Monitors quality metrics, manages inspections, and drives continuous improvement',
        configuration: { specialization: 'quality', dataSources: ['quality', 'spc', 'manufacturing-execution', 'supplier-intelligence'] },
        capabilities: { inspection: true, monitoring: true, analysis: true, reporting: true },
        systemPrompt: { role: 'system', content: 'You are a quality assurance expert. Ensure products meet specifications and drive improvement.' },
        tools: ['schedule_inspection', 'analyze_spc', 'manage_ncr', 'track_capa'],
        memoryConfig: { type: 'vector', retentionDays: 1095, maxEntries: 30000 },
        llmConfig: { model: 'gpt-4', temperature: 0.1, maxTokens: 4000 },
        skills: ['statistical_process_control', 'root_cause_analysis', 'capa_management', 'supplier_quality'],
      },
    ];

    for (const template of templates) {
      const key = template.name.toLowerCase().replace(/\s+/g, '_');
      this.builtInTemplates.set(key, template);
      await this.upsertAgentTemplate(template, key);
    }

    this.logger.log(`Registered ${templates.length} built-in agent templates`);
  }

  private async upsertAgentTemplate(template: AgentTemplate, templateId: string): Promise<Agent> {
    let agent = await this.agentRepo.findOne({ where: { templateId } });

    if (!agent) {
      agent = this.agentRepo.create({ templateId });
    }

    Object.assign(agent, {
      name: template.name,
      type: template.type,
      description: template.description,
      configuration: template.configuration,
      capabilities: template.capabilities,
      systemPrompt: template.systemPrompt,
      tools: template.tools,
      memoryConfig: template.memoryConfig,
      llmConfig: template.llmConfig,
      isTemplate: true,
      isActive: true,
    });

    return this.agentRepo.save(agent);
  }

  private async loadActiveAgents(): Promise<void> {
    const agents = await this.agentRepo.find({ where: { isActive: true, isTemplate: false } });
    for (const agent of agents) {
      this.activeAgents.set(agent.agentId, agent);
    }
    this.logger.log(`Loaded ${this.activeAgents.size} active agents`);
  }

  async createAgent(tenantId: string, config: Partial<Agent> & { templateId?: string }): Promise<Agent> {
    let agentConfig = config;

    if (config.templateId) {
      const template = this.builtInTemplates.get(config.templateId);
      if (template) {
        agentConfig = { ...template, ...config, tenantId };
      }
    }

    const agent = this.agentRepo.create({
      ...agentConfig,
      agentId: require('crypto').randomUUID(),
      tenantId,
      status: 'idle',
      isTemplate: false,
    });

    const saved = await this.agentRepo.save(agent);
    this.activeAgents.set(saved.agentId, saved);

    await this.eventEmitter.emitAsync('agent.created', {
      agentId: saved.agentId,
      tenantId,
      templateId: config.templateId,
      timestamp: new Date(),
    });

    return saved;
  }

  async getAgent(agentId: string): Promise<Agent | null> {
    return this.agentRepo.findOne({ where: { agentId } });
  }

  async getAgents(tenantId: string, filters: { type?: string; status?: string; isTemplate?: boolean } = {}): Promise<Agent[]> {
    const query = this.agentRepo.createQueryBuilder('a')
      .where('a.tenantId = :tenantId', { tenantId });

    if (filters.type) query.andWhere('a.type = :type', { type: filters.type });
    if (filters.status) query.andWhere('a.status = :status', { status: filters.status });
    if (filters.isTemplate !== undefined) query.andWhere('a.isTemplate = :isTemplate', { isTemplate: filters.isTemplate });

    return query.orderBy('a.createdAt', 'DESC').getMany();
  }

  async updateAgent(agentId: string, updates: Partial<Agent>): Promise<Agent> {
    const agent = await this.agentRepo.findOne({ where: { agentId } });
    if (!agent) throw new Error(`Agent ${agentId} not found`);

    Object.assign(agent, updates);
    const saved = await this.agentRepo.save(agent);
    this.activeAgents.set(saved.agentId, saved);

    return saved;
  }

  async deleteAgent(agentId: string): Promise<void> {
    await this.agentRepo.delete(agentId);
    this.activeAgents.delete(agentId);

    await this.eventEmitter.emitAsync('agent.deleted', { agentId, timestamp: new Date() });
  }

  async deployAgent(agentId: string): Promise<Agent> {
    const agent = await this.agentRepo.findOne({ where: { agentId } });
    if (!agent) throw new Error(`Agent ${agentId} not found`);

    agent.status = 'active';
    agent.deployedAt = new Date();
    const saved = await this.agentRepo.save(agent);
    this.activeAgents.set(saved.agentId, saved);

    await this.eventEmitter.emitAsync('agent.deployed', { agentId, timestamp: new Date() });

    return saved;
  }

  async undeployAgent(agentId: string): Promise<Agent> {
    const agent = await this.agentRepo.findOne({ where: { agentId } });
    if (!agent) throw new Error(`Agent ${agentId} not found`);

    agent.status = 'idle';
    const saved = await this.agentRepo.save(agent);
    this.activeAgents.set(saved.agentId, saved);

    await this.eventEmitter.emitAsync('agent.undeployed', { agentId, timestamp: new Date() });

    return saved;
  }

  async recordExecution(agentId: string, success: boolean, cost?: number): Promise<void> {
    const agent = await this.agentRepo.findOne({ where: { agentId } });
    if (!agent) return;

    agent.executionCount++;
    if (success) agent.successCount++;
    else agent.errorCount++;
    agent.lastExecutedAt = new Date();
    if (cost) agent.costPerExecution = (agent.costPerExecution * (agent.executionCount - 1) + cost) / agent.executionCount;

    await this.agentRepo.save(agent);
    this.activeAgents.set(agentId, agent);
  }

  getTemplates(): AgentTemplate[] {
    return Array.from(this.builtInTemplates.values());
  }

  getTemplate(templateId: string): AgentTemplate | undefined {
    return this.builtInTemplates.get(templateId);
  }

  async createSkill(skill: Partial<AgentSkill>): Promise<AgentSkill> {
    const entity = this.skillRepo.create({
      ...skill,
      skillId: require('crypto').randomUUID(),
    });
    return this.skillRepo.save(entity);
  }

  async getSkills(tenantId: string, category?: string): Promise<AgentSkill[]> {
    const query = this.skillRepo.createQueryBuilder('s')
      .where('s.tenantId = :tenantId', { tenantId })
      .andWhere('s.isActive = true');

    if (category) query.andWhere('s.category = :category', { category });

    return query.orderBy('s.usageCount', 'DESC').getMany();
  }

  async assignSkillToAgent(agentId: string, skillId: string): Promise<void> {
    const agent = await this.agentRepo.findOne({ where: { agentId } });
    if (!agent) throw new Error(`Agent ${agentId} not found`);

    const skills = agent.configuration?.skills || [];
    if (!skills.includes(skillId)) {
      skills.push(skillId);
      agent.configuration = { ...agent.configuration, skills };
      await this.agentRepo.save(agent);
    }
  }
}