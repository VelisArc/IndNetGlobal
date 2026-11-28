import { Injectable, OnModuleInit } from '@nestjs/common';
import { FeatureDefinition, FeatureCategory, FeatureAccessLevel, MeteringType } from '../entities/feature-entitlement.entity';

@Injectable()
export class FeatureRegistryService implements OnModuleInit {
  private features: Map<string, FeatureDefinition> = new Map();
  private categoryIndex: Map<FeatureCategory, Set<string>> = new Map();

  onModuleInit() {
    this.registerCoreFeatures();
    this.registerAnalyticsFeatures();
    this.registerAiMlFeatures();
    this.registerIntegrationFeatures();
    this.registerAdvancedWorkflowFeatures();
    this.registerBlockchainFeatures();
    this.registerCollaborationFeatures();
    this.registerSecurityFeatures();
    this.registerComplianceFeatures();
    this.registerFinopsFeatures();
    this.registerDeveloperPlatformFeatures();
    this.registerMarketplaceFeatures();
    this.registerSupplyChainFeatures();
    this.registerEsgFeatures();
  }

  private register(feature: FeatureDefinition) {
    this.features.set(feature.key, feature);
    if (!this.categoryIndex.has(feature.category)) {
      this.categoryIndex.set(feature.category, new Set());
    }
    this.categoryIndex.get(feature.category)!.add(feature.key);
  }

  private registerCoreFeatures() {
    this.register({
      key: 'core.dashboard',
      name: 'Dashboard & Overview',
      description: 'Access to the main workspace dashboard with KPIs and overview metrics',
      category: FeatureCategory.CORE,
      default_access_level: FeatureAccessLevel.FULL,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: -1,
      dependencies: [],
      conflicts: [],
      tags: ['core', 'dashboard', 'overview'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'core.profile',
      name: 'Profile Management',
      description: 'Manage user and company profile information',
      category: FeatureCategory.CORE,
      default_access_level: FeatureAccessLevel.FULL,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: -1,
      dependencies: [],
      conflicts: [],
      tags: ['core', 'profile', 'settings'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'core.team',
      name: 'Team Management',
      description: 'Invite, manage roles, and organize team members',
      category: FeatureCategory.CORE,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_SEAT,
      default_metering_rate: 0,
      default_metering_limit: 5,
      dependencies: [],
      conflicts: [],
      tags: ['core', 'team', 'collaboration'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'core.api_keys',
      name: 'API Keys Management',
      description: 'Create and manage API keys for programmatic access',
      category: FeatureCategory.CORE,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 10,
      dependencies: [],
      conflicts: [],
      tags: ['core', 'api', 'integration'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'core.webhooks',
      name: 'Webhook Configuration',
      description: 'Configure webhook endpoints for event notifications',
      category: FeatureCategory.CORE,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 20,
      dependencies: [],
      conflicts: [],
      tags: ['core', 'webhooks', 'integration'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'core.notifications',
      name: 'Notification Center',
      description: 'Real-time notifications and alert management',
      category: FeatureCategory.CORE,
      default_access_level: FeatureAccessLevel.FULL,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: -1,
      dependencies: [],
      conflicts: [],
      tags: ['core', 'notifications', 'alerts'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'core.audit_log',
      name: 'Audit Log Access',
      description: 'View audit trails and compliance logs',
      category: FeatureCategory.CORE,
      default_access_level: FeatureAccessLevel.READ,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: -1,
      dependencies: [],
      conflicts: [],
      tags: ['core', 'audit', 'compliance'],
      is_beta: false,
      is_deprecated: false,
    });
  }

  private registerAnalyticsFeatures() {
    this.register({
      key: 'analytics.basic_reports',
      name: 'Basic Reports',
      description: 'Pre-built reports for procurement, inventory, and operations',
      category: FeatureCategory.ANALYTICS,
      default_access_level: FeatureAccessLevel.READ,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 50,
      dependencies: ['core.dashboard'],
      conflicts: [],
      tags: ['analytics', 'reports', 'bi'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'analytics.custom_reports',
      name: 'Custom Report Builder',
      description: 'Create custom reports with drag-and-drop builder',
      category: FeatureCategory.ANALYTICS,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 20,
      dependencies: ['analytics.basic_reports'],
      conflicts: [],
      tags: ['analytics', 'reports', 'custom', 'builder'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'analytics.advanced_analytics',
      name: 'Advanced Analytics Platform',
      description: 'Forecasting, cohort analysis, segmentation, optimization, attribution, anomaly detection',
      category: FeatureCategory.ANALYTICS,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 0.10,
      default_metering_limit: 1000,
      dependencies: ['analytics.basic_reports'],
      conflicts: [],
      tags: ['analytics', 'advanced', 'ml', 'forecasting'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'analytics.real_time_streaming',
      name: 'Real-time Streaming Analytics',
      description: 'Complex event processing, pattern detection, live dashboards',
      category: FeatureCategory.ANALYTICS,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_API_CALL,
      default_metering_rate: 0.001,
      default_metering_limit: 100000,
      dependencies: ['analytics.advanced_analytics'],
      conflicts: [],
      tags: ['analytics', 'streaming', 'real-time', 'cep'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'analytics.embedded_bi',
      name: 'Embedded Business Intelligence',
      description: 'White-label BI embedding for customer-facing analytics',
      category: FeatureCategory.ANALYTICS,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_SEAT,
      default_metering_rate: 50,
      default_metering_limit: 5,
      dependencies: ['analytics.custom_reports'],
      conflicts: [],
      tags: ['analytics', 'embedded', 'bi', 'white-label'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'analytics.self_service_bi',
      name: 'Self-Service BI',
      description: 'Ad-hoc analysis, data exploration, visualization builder for business users',
      category: FeatureCategory.ANALYTICS,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 100,
      dependencies: ['analytics.basic_reports'],
      conflicts: [],
      tags: ['analytics', 'self-service', 'bi', 'exploration'],
      is_beta: false,
      is_deprecated: false,
    });
  }

  private registerAiMlFeatures() {
    this.register({
      key: 'ai_ml.assistant',
      name: 'AI Assistant Chat',
      description: 'Conversational AI assistant for queries and task automation',
      category: FeatureCategory.AI_ML,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_AI_INFERENCE,
      default_metering_rate: 0.01,
      default_metering_limit: 500,
      dependencies: [],
      conflicts: [],
      tags: ['ai', 'assistant', 'chat', 'llm'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'ai_ml.agents',
      name: 'Autonomous AI Agents',
      description: 'Deploy and manage autonomous AI agents with decision-making capabilities',
      category: FeatureCategory.AI_ML,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_AI_INFERENCE,
      default_metering_rate: 0.05,
      default_metering_limit: 1000,
      dependencies: ['ai_ml.assistant'],
      conflicts: [],
      tags: ['ai', 'agents', 'autonomous', 'automation'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'ai_ml.workflow_builder',
      name: 'AI Workflow Builder',
      description: 'Visual workflow builder with AI-powered node suggestions and automation',
      category: FeatureCategory.AI_ML,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 0.02,
      default_metering_limit: 200,
      dependencies: ['ai_ml.assistant'],
      conflicts: [],
      tags: ['ai', 'workflow', 'builder', 'automation'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'ai_ml.document_intelligence',
      name: 'Document Intelligence',
      description: 'OCR, classification, extraction, and validation for documents',
      category: FeatureCategory.AI_ML,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_DOCUMENT,
      default_metering_rate: 0.50,
      default_metering_limit: 100,
      dependencies: [],
      conflicts: [],
      tags: ['ai', 'document', 'ocr', 'extraction', 'idp'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'ai_ml.predictive_analytics',
      name: 'Predictive Analytics Engine',
      description: 'Demand forecasting, price prediction, risk scoring with Prophet/ARIMA/LSTM/XGBoost',
      category: FeatureCategory.AI_ML,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 0.10,
      default_metering_limit: 500,
      dependencies: ['analytics.advanced_analytics'],
      conflicts: [],
      tags: ['ai', 'predictive', 'forecasting', 'ml'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'ai_ml.automl',
      name: 'AutoML Platform',
      description: 'Automated machine learning model training, selection, and deployment',
      category: FeatureCategory.AI_ML,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 1.00,
      default_metering_limit: 50,
      dependencies: ['ai_ml.predictive_analytics'],
      conflicts: [],
      tags: ['ai', 'automl', 'training', 'deployment'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'ai_ml.model_registry',
      name: 'ML Model Registry',
      description: 'Model versioning, deployment, monitoring, A/B testing, and governance',
      category: FeatureCategory.AI_ML,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 20,
      dependencies: ['ai_ml.automl'],
      conflicts: [],
      tags: ['ai', 'model', 'registry', 'mlops', 'governance'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'ai_ml.causal_inference',
      name: 'Causal Inference Engine',
      description: 'Counterfactual analysis, treatment effect estimation, causal graphs',
      category: FeatureCategory.AI_ML,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 0.25,
      default_metering_limit: 100,
      dependencies: ['ai_ml.predictive_analytics'],
      conflicts: [],
      tags: ['ai', 'causal', 'inference', 'experimentation'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'ai_ml.graph_neural_networks',
      name: 'Graph Neural Networks',
      description: 'Supply chain graph embeddings, relationship prediction, network analysis',
      category: FeatureCategory.AI_ML,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 0.50,
      default_metering_limit: 50,
      dependencies: ['ai_ml.predictive_analytics'],
      conflicts: [],
      tags: ['ai', 'gnn', 'graph', 'network', 'embeddings'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'ai_ml.simulation',
      name: 'Simulation & Digital Twin',
      description: 'Monte Carlo simulation, scenario planning, what-if analysis for supply chain',
      category: FeatureCategory.AI_ML,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 0.20,
      default_metering_limit: 200,
      dependencies: ['ai_ml.predictive_analytics'],
      conflicts: [],
      tags: ['ai', 'simulation', 'digital-twin', 'scenario-planning'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'ai_ml.rag',
      name: 'Retrieval-Augmented Generation (RAG)',
      description: 'Knowledge base with semantic search, document chunking, and LLM grounding',
      category: FeatureCategory.AI_ML,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_AI_INFERENCE,
      default_metering_rate: 0.02,
      default_metering_limit: 1000,
      dependencies: ['ai_ml.assistant'],
      conflicts: [],
      tags: ['ai', 'rag', 'knowledge-base', 'semantic-search'],
      is_beta: false,
      is_deprecated: false,
    });
  }

  private registerIntegrationFeatures() {
    this.register({
      key: 'integrations.erp',
      name: 'ERP Integrations',
      description: 'Pre-built connectors for SAP, Oracle, NetSuite, Microsoft Dynamics, Infor',
      category: FeatureCategory.INTEGRATIONS,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_TRANSACTION,
      default_metering_rate: 0.05,
      default_metering_limit: 1000,
      dependencies: ['core.api_keys', 'core.webhooks'],
      conflicts: [],
      tags: ['integrations', 'erp', 'sap', 'oracle', 'netsuite'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'integrations.wms',
      name: 'WMS Integrations',
      description: 'Warehouse management system connectors (BlueYonder, Manhattan, HighJump, etc.)',
      category: FeatureCategory.INTEGRATIONS,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_TRANSACTION,
      default_metering_rate: 0.05,
      default_metering_limit: 1000,
      dependencies: ['core.api_keys', 'core.webhooks'],
      conflicts: [],
      tags: ['integrations', 'wms', 'warehouse'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'integrations.tms',
      name: 'TMS Integrations',
      description: 'Transportation management system connectors',
      category: FeatureCategory.INTEGRATIONS,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_TRANSACTION,
      default_metering_rate: 0.05,
      default_metering_limit: 1000,
      dependencies: ['core.api_keys', 'core.webhooks'],
      conflicts: [],
      tags: ['integrations', 'tms', 'transportation'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'integrations.edi',
      name: 'EDI/B2B Integration',
      description: 'Electronic data interchange for ANSI X12, EDIFACT, TRADACOMS standards',
      category: FeatureCategory.INTEGRATIONS,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_TRANSACTION,
      default_metering_rate: 0.10,
      default_metering_limit: 5000,
      dependencies: ['core.api_keys', 'core.webhooks'],
      conflicts: [],
      tags: ['integrations', 'edi', 'b2b', 'x12', 'edifact'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'integrations.custom_api',
      name: 'Custom API Integration Builder',
      description: 'Low-code builder for custom REST/GraphQL/SOAP integrations',
      category: FeatureCategory.INTEGRATIONS,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_API_CALL,
      default_metering_rate: 0.001,
      default_metering_limit: 100000,
      dependencies: ['core.api_keys'],
      conflicts: [],
      tags: ['integrations', 'custom', 'api', 'low-code'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'integrations.marketplace',
      name: 'Integration Marketplace',
      description: 'Browse, install, and manage third-party integrations',
      category: FeatureCategory.INTEGRATIONS,
      default_access_level: FeatureAccessLevel.READ,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: -1,
      dependencies: ['integrations.custom_api'],
      conflicts: [],
      tags: ['integrations', 'marketplace', 'ecosystem'],
      is_beta: true,
      is_deprecated: false,
    });
  }

  private registerAdvancedWorkflowFeatures() {
    this.register({
      key: 'workflow.basic',
      name: 'Basic Workflow Engine',
      description: 'Sequential approval workflows with conditions and notifications',
      category: FeatureCategory.ADVANCED_WORKFLOW,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 50,
      dependencies: ['core.notifications'],
      conflicts: [],
      tags: ['workflow', 'approval', 'automation'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'workflow.advanced',
      name: 'Advanced Workflow Engine',
      description: 'Parallel branches, loops, human-in-the-loop, SLA management, escalation',
      category: FeatureCategory.ADVANCED_WORKFLOW,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 0.05,
      default_metering_limit: 500,
      dependencies: ['workflow.basic'],
      conflicts: [],
      tags: ['workflow', 'advanced', 'human-in-loop', 'sla', 'escalation'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'workflow.visual_builder',
      name: 'Visual Workflow Builder',
      description: 'Drag-and-drop workflow designer with real-time preview',
      category: FeatureCategory.ADVANCED_WORKFLOW,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 100,
      dependencies: ['workflow.advanced'],
      conflicts: [],
      tags: ['workflow', 'visual', 'builder', 'designer'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'workflow.ai_orchestration',
      name: 'AI-Powered Workflow Orchestration',
      description: 'ML-driven routing, intelligent task assignment, predictive completion',
      category: FeatureCategory.ADVANCED_WORKFLOW,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 0.10,
      default_metering_limit: 200,
      dependencies: ['workflow.advanced', 'ai_ml.agents'],
      conflicts: [],
      tags: ['workflow', 'ai', 'orchestration', 'ml'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'workflow.process_mining',
      name: 'Process Mining & Discovery',
      description: 'Automated process discovery, conformance checking, bottleneck analysis',
      category: FeatureCategory.ADVANCED_WORKFLOW,
      default_access_level: FeatureAccessLevel.READ,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 0.50,
      default_metering_limit: 50,
      dependencies: ['workflow.advanced'],
      conflicts: [],
      tags: ['workflow', 'process-mining', 'discovery', 'analysis'],
      is_beta: true,
      is_deprecated: false,
    });
  }

  private registerBlockchainFeatures() {
    this.register({
      key: 'blockchain.traceability',
      name: 'Supply Chain Traceability',
      description: 'End-to-end product traceability with immutable blockchain records',
      category: FeatureCategory.BLOCKCHAIN,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_TRANSACTION,
      default_metering_rate: 0.01,
      default_metering_limit: 10000,
      dependencies: [],
      conflicts: [],
      tags: ['blockchain', 'traceability', 'supply-chain', 'immutable'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'blockchain.smart_contracts',
      name: 'Smart Contract Management',
      description: 'Deploy, manage, and execute smart contracts (ERC20, ERC721, ERC1155)',
      category: FeatureCategory.BLOCKCHAIN,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_TRANSACTION,
      default_metering_rate: 0.10,
      default_metering_limit: 1000,
      dependencies: ['blockchain.traceability'],
      conflicts: [],
      tags: ['blockchain', 'smart-contracts', 'ethereum', 'evm'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'blockchain.tokenization',
      name: 'Asset Tokenization',
      description: 'Tokenize physical assets, carbon credits, warehouse receipts, invoices',
      category: FeatureCategory.BLOCKCHAIN,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_TRANSACTION,
      default_metering_rate: 0.25,
      default_metering_limit: 500,
      dependencies: ['blockchain.smart_contracts'],
      conflicts: [],
      tags: ['blockchain', 'tokenization', 'assets', 'carbon-credits', 'nfts'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'blockchain.oracle',
      name: 'Oracle Integration',
      description: 'Connect smart contracts to off-chain data (price feeds, IoT, APIs)',
      category: FeatureCategory.BLOCKCHAIN,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_API_CALL,
      default_metering_rate: 0.005,
      default_metering_limit: 10000,
      dependencies: ['blockchain.smart_contracts'],
      conflicts: [],
      tags: ['blockchain', 'oracle', 'data-feeds', 'iot'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'blockchain.verification',
      name: 'Blockchain Verification',
      description: 'Cryptographic verification of documents, certificates, and transactions',
      category: FeatureCategory.BLOCKCHAIN,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_TRANSACTION,
      default_metering_rate: 0.02,
      default_metering_limit: 1000,
      dependencies: ['blockchain.traceability'],
      conflicts: [],
      tags: ['blockchain', 'verification', 'cryptographic', 'proof'],
      is_beta: false,
      is_deprecated: false,
    });
  }

  private registerCollaborationFeatures() {
    this.register({
      key: 'collaboration.documents',
      name: 'Document Collaboration',
      description: 'Real-time co-editing with Operational Transform, comments, suggestions',
      category: FeatureCategory.COLLABORATION,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 100,
      dependencies: ['core.dashboard'],
      conflicts: [],
      tags: ['collaboration', 'documents', 'real-time', 'editing'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'collaboration.whiteboard',
      name: 'Collaborative Whiteboard',
      description: 'Infinite canvas for diagramming, brainstorming, process mapping',
      category: FeatureCategory.COLLABORATION,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 50,
      dependencies: ['collaboration.documents'],
      conflicts: [],
      tags: ['collaboration', 'whiteboard', 'diagramming', 'brainstorming'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'collaboration.video_conferencing',
      name: 'Integrated Video Conferencing',
      description: 'Built-in video calls with screen sharing, recording, transcription',
      category: FeatureCategory.COLLABORATION,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_SEAT,
      default_metering_rate: 10,
      default_metering_limit: 10,
      dependencies: ['collaboration.documents'],
      conflicts: [],
      tags: ['collaboration', 'video', 'conferencing', 'meetings'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'collaboration.presence',
      name: 'Real-time Presence & Awareness',
      description: 'User presence, cursors, selections, typing indicators across apps',
      category: FeatureCategory.COLLABORATION,
      default_access_level: FeatureAccessLevel.FULL,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: -1,
      dependencies: ['collaboration.documents'],
      conflicts: [],
      tags: ['collaboration', 'presence', 'awareness', 'real-time'],
      is_beta: false,
      is_deprecated: false,
    });
  }

  private registerSecurityFeatures() {
    this.register({
      key: 'security.zero_trust',
      name: 'Zero Trust Architecture',
      description: 'Continuous verification, device trust, micro-segmentation, least privilege',
      category: FeatureCategory.SECURITY,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_SEAT,
      default_metering_rate: 5,
      default_metering_limit: 100,
      dependencies: ['core.api_keys'],
      conflicts: [],
      tags: ['security', 'zero-trust', 'device-trust', 'micro-segmentation'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'security.threat_detection',
      name: 'Advanced Threat Detection',
      description: 'ML-powered anomaly detection, UEBA, insider threat, automated response',
      category: FeatureCategory.SECURITY,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_API_CALL,
      default_metering_rate: 0.0001,
      default_metering_limit: 1000000,
      dependencies: ['security.zero_trust'],
      conflicts: [],
      tags: ['security', 'threat-detection', 'ueba', 'ml', 'anomaly'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'security.dlp',
      name: 'Data Loss Prevention',
      description: 'Content inspection, classification, policy enforcement, exfiltration prevention',
      category: FeatureCategory.SECURITY,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_GB_BANDWIDTH,
      default_metering_rate: 1,
      default_metering_limit: 100,
      dependencies: ['security.zero_trust'],
      conflicts: [],
      tags: ['security', 'dlp', 'data-protection', 'classification'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'security.siem_integration',
      name: 'SIEM Integration',
      description: 'Native Splunk, Sentinel, Datadog, Elastic integrations with correlated alerts',
      category: FeatureCategory.SECURITY,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 10,
      dependencies: ['security.threat_detection'],
      conflicts: [],
      tags: ['security', 'siem', 'integration', 'alerts'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'security.advanced_rbac',
      name: 'Advanced RBAC & ABAC',
      description: 'Attribute-based access control, dynamic policies, context-aware permissions',
      category: FeatureCategory.SECURITY,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: -1,
      dependencies: ['core.profile'],
      conflicts: [],
      tags: ['security', 'rbac', 'abac', 'permissions', 'policies'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'security.secrets_management',
      name: 'Secrets & Key Management',
      description: 'Centralized secrets vault, rotation, encryption keys, HSM integration',
      category: FeatureCategory.SECURITY,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 1000,
      dependencies: ['core.api_keys'],
      conflicts: [],
      tags: ['security', 'secrets', 'vault', 'encryption', 'hsm'],
      is_beta: false,
      is_deprecated: false,
    });
  }

  private registerComplianceFeatures() {
    this.register({
      key: 'compliance.regulatory_mapping',
      name: 'Regulatory Mapping Engine',
      description: 'Map regulations to controls, automated gap analysis, evidence collection',
      category: FeatureCategory.COMPLIANCE,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 50,
      dependencies: ['core.audit_log'],
      conflicts: [],
      tags: ['compliance', 'regulatory', 'mapping', 'gap-analysis'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'compliance.automated_reporting',
      name: 'Automated Compliance Reporting',
      description: 'Generate SOC2, ISO27001, GDPR, CCPA, SOX reports with evidence',
      category: FeatureCategory.COMPLIANCE,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 10,
      default_metering_limit: 20,
      dependencies: ['compliance.regulatory_mapping'],
      conflicts: [],
      tags: ['compliance', 'reporting', 'soc2', 'iso27001', 'gdpr'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'compliance.policy_engine',
      name: 'Policy-as-Code Engine',
      description: 'Define, version, and enforce compliance policies as code (OPA/Rego)',
      category: FeatureCategory.COMPLIANCE,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 100,
      dependencies: ['compliance.regulatory_mapping'],
      conflicts: [],
      tags: ['compliance', 'policy', 'opa', 'rego', 'as-code'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'compliance.data_residency',
      name: 'Data Residency & Sovereignty',
      description: 'Geo-fencing, data localization, cross-border transfer controls',
      category: FeatureCategory.COMPLIANCE,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_GB_STORAGE,
      default_metering_rate: 0.50,
      default_metering_limit: 1000,
      dependencies: [],
      conflicts: [],
      tags: ['compliance', 'data-residency', 'sovereignty', 'geo-fencing'],
      is_beta: true,
      is_deprecated: false,
    });
  }

  private registerFinopsFeatures() {
    this.register({
      key: 'finops.cost_visibility',
      name: 'Cloud Cost Visibility',
      description: 'Multi-cloud cost allocation, showback/chargeback, anomaly detection',
      category: FeatureCategory.FINOPS,
      default_access_level: FeatureAccessLevel.READ,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: -1,
      dependencies: [],
      conflicts: [],
      tags: ['finops', 'cost', 'cloud', 'visibility', 'allocation'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'finops.budget_management',
      name: 'Budget Management & Forecasting',
      description: 'Budgets, forecasts, alerts, variance analysis, commit optimization',
      category: FeatureCategory.FINOPS,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 50,
      dependencies: ['finops.cost_visibility'],
      conflicts: [],
      tags: ['finops', 'budget', 'forecasting', 'variance'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'finops.spend_optimization',
      name: 'Spend Optimization Engine',
      description: 'Rightsizing, reserved instances, savings plans, spot orchestration',
      category: FeatureCategory.FINOPS,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 5,
      default_metering_limit: 100,
      dependencies: ['finops.budget_management'],
      conflicts: [],
      tags: ['finops', 'optimization', 'rightsizing', 'savings'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'finops.chargeback',
      name: 'Automated Chargeback/Showback',
      description: 'Allocate costs to teams/projects, generate invoices, integrate with ERP',
      category: FeatureCategory.FINOPS,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_TRANSACTION,
      default_metering_rate: 0.05,
      default_metering_limit: 10000,
      dependencies: ['finops.budget_management'],
      conflicts: [],
      tags: ['finops', 'chargeback', 'showback', 'allocation', 'erp'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'finops.supply_chain_finance',
      name: 'Supply Chain Finance Platform',
      description: 'Dynamic discounting, invoice factoring, early payment programs, working capital optimization',
      category: FeatureCategory.FINOPS,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_TRANSACTION,
      default_metering_rate: 0.10,
      default_metering_limit: 5000,
      dependencies: ['finops.budget_management'],
      conflicts: [],
      tags: ['finops', 'supply-chain-finance', 'factoring', 'discounting', 'working-capital'],
      is_beta: true,
      is_deprecated: false,
    });
  }

  private registerDeveloperPlatformFeatures() {
    this.register({
      key: 'developer.api_gateway',
      name: 'API Gateway',
      description: 'Rate limiting, authentication, transformation, caching, analytics',
      category: FeatureCategory.DEVELOPER_PLATFORM,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_API_CALL,
      default_metering_rate: 0.0001,
      default_metering_limit: 10000000,
      dependencies: ['core.api_keys'],
      conflicts: [],
      tags: ['developer', 'api-gateway', 'rate-limiting', 'analytics'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'developer.developer_portal',
      name: 'Developer Portal',
      description: 'Self-service API documentation, sandbox, key management, analytics',
      category: FeatureCategory.DEVELOPER_PLATFORM,
      default_access_level: FeatureAccessLevel.READ,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: -1,
      dependencies: ['developer.api_gateway'],
      conflicts: [],
      tags: ['developer', 'portal', 'documentation', 'sandbox'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'developer.api_monetization',
      name: 'API Monetization',
      description: 'Usage-based billing, subscription plans, revenue sharing, marketplace',
      category: FeatureCategory.DEVELOPER_PLATFORM,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_TRANSACTION,
      default_metering_rate: 0.02,
      default_metering_limit: 10000,
      dependencies: ['developer.api_gateway', 'finops.chargeback'],
      conflicts: [],
      tags: ['developer', 'monetization', 'billing', 'marketplace', 'revenue'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'developer.sdk_generation',
      name: 'Auto SDK Generation',
      description: 'Generate TypeScript, Python, Go, Java SDKs from OpenAPI specs',
      category: FeatureCategory.DEVELOPER_PLATFORM,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 50,
      dependencies: ['developer.api_gateway'],
      conflicts: [],
      tags: ['developer', 'sdk', 'generation', 'typescript', 'python'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'developer.webhook_management',
      name: 'Advanced Webhook Management',
      description: 'Retry policies, dead letter queues, signature verification, replay',
      category: FeatureCategory.DEVELOPER_PLATFORM,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_API_CALL,
      default_metering_rate: 0.0005,
      default_metering_limit: 1000000,
      dependencies: ['core.webhooks'],
      conflicts: [],
      tags: ['developer', 'webhooks', 'retry', 'dlq', 'replay'],
      is_beta: false,
      is_deprecated: false,
    });
  }

  private registerMarketplaceFeatures() {
    this.register({
      key: 'marketplace.public_listing',
      name: 'Public Marketplace Listings',
      description: 'Publish products/services to public marketplace with SEO',
      category: FeatureCategory.MARKETPLACE,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 100,
      dependencies: ['core.profile'],
      conflicts: [],
      tags: ['marketplace', 'public', 'listing', 'seo'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'marketplace.private_marketplace',
      name: 'Private Marketplace',
      description: 'Curated supplier network with negotiated pricing and terms',
      category: FeatureCategory.MARKETPLACE,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: 50,
      dependencies: ['marketplace.public_listing'],
      conflicts: [],
      tags: ['marketplace', 'private', 'curated', 'negotiated'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'marketplace.auctions',
      name: 'Reverse Auctions & Bidding',
      description: 'Real-time bidding, Dutch auctions, sealed bids, auto-award rules',
      category: FeatureCategory.MARKETPLACE,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_TRANSACTION,
      default_metering_rate: 0.25,
      default_metering_limit: 200,
      dependencies: ['marketplace.private_marketplace'],
      conflicts: [],
      tags: ['marketplace', 'auctions', 'bidding', 'reverse-auction'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'marketplace.dynamic_pricing',
      name: 'Dynamic Pricing Engine',
      description: 'ML-powered pricing optimization, demand-based pricing, competitor tracking',
      category: FeatureCategory.MARKETPLACE,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 0.10,
      default_metering_limit: 500,
      dependencies: ['marketplace.auctions', 'ai_ml.predictive_analytics'],
      conflicts: [],
      tags: ['marketplace', 'dynamic-pricing', 'ml', 'optimization'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'marketplace.ratings_reviews',
      name: 'Ratings & Reviews System',
      description: 'Verified reviews, ratings, response management, sentiment analysis',
      category: FeatureCategory.MARKETPLACE,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: -1,
      dependencies: ['marketplace.public_listing'],
      conflicts: [],
      tags: ['marketplace', 'ratings', 'reviews', 'sentiment'],
      is_beta: false,
      is_deprecated: false,
    });
  }

  private registerSupplyChainFeatures() {
    this.register({
      key: 'supply_chain.digital_twin',
      name: 'Supply Chain Digital Twin',
      description: 'Real-time simulation, scenario planning, what-if analysis, network optimization',
      category: FeatureCategory.SUPPLY_CHAIN,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 0.50,
      default_metering_limit: 100,
      dependencies: ['ai_ml.simulation', 'ai_ml.graph_neural_networks'],
      conflicts: [],
      tags: ['supply-chain', 'digital-twin', 'simulation', 'optimization'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'supply_chain.network_design',
      name: 'Network Design & Optimization',
      description: 'Facility location, capacity planning, flow optimization, risk-aware design',
      category: FeatureCategory.SUPPLY_CHAIN,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 2.00,
      default_metering_limit: 20,
      dependencies: ['supply_chain.digital_twin'],
      conflicts: [],
      tags: ['supply-chain', 'network-design', 'optimization', 'facility-location'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'supply_chain.risk_management',
      name: 'Supply Chain Risk Management',
      description: 'Multi-tier risk mapping, disruption monitoring, resilience scoring, mitigation planning',
      category: FeatureCategory.SUPPLY_CHAIN,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 0.25,
      default_metering_limit: 200,
      dependencies: ['ai_ml.predictive_analytics'],
      conflicts: [],
      tags: ['supply-chain', 'risk', 'resilience', 'disruption', 'multi-tier'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'supply_chain.demand_planning',
      name: 'Advanced Demand Planning',
      description: 'Collaborative forecasting, promotion planning, new product intro, S&OP integration',
      category: FeatureCategory.SUPPLY_CHAIN,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 0.10,
      default_metering_limit: 500,
      dependencies: ['ai_ml.predictive_analytics'],
      conflicts: [],
      tags: ['supply-chain', 'demand-planning', 'forecasting', 's&op'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'supply_chain.inventory_optimization',
      name: 'Multi-Echelon Inventory Optimization',
      description: 'MEIO, safety stock optimization, service level optimization, replenishment policies',
      category: FeatureCategory.SUPPLY_CHAIN,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 0.10,
      default_metering_limit: 500,
      dependencies: ['ai_ml.predictive_analytics'],
      conflicts: [],
      tags: ['supply-chain', 'inventory', 'optimization', 'meio', 'safety-stock'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'supply_chain.supplier_lifecycle',
      name: 'Supplier Lifecycle Management',
      description: 'Onboarding, qualification, performance, development, risk, offboarding',
      category: FeatureCategory.SUPPLY_CHAIN,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_SEAT,
      default_metering_rate: 25,
      default_metering_limit: 50,
      dependencies: ['core.profile'],
      conflicts: [],
      tags: ['supply-chain', 'supplier', 'lifecycle', 'onboarding', 'performance'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'supply_chain.contract_lifecycle',
      name: 'Contract Lifecycle Management',
      description: 'Authoring, negotiation, approval, execution, obligation tracking, renewal',
      category: FeatureCategory.SUPPLY_CHAIN,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_DOCUMENT,
      default_metering_rate: 1.00,
      default_metering_limit: 200,
      dependencies: ['workflow.advanced'],
      conflicts: [],
      tags: ['supply-chain', 'contracts', 'lifecycle', 'obligations', 'renewal'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'supply_chain.logistics_visibility',
      name: 'End-to-End Logistics Visibility',
      description: 'Real-time tracking, predictive ETA, exception management, carrier performance',
      category: FeatureCategory.SUPPLY_CHAIN,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_TRANSACTION,
      default_metering_rate: 0.05,
      default_metering_limit: 10000,
      dependencies: ['integrations.tms'],
      conflicts: [],
      tags: ['supply-chain', 'logistics', 'visibility', 'tracking', 'eta'],
      is_beta: false,
      is_deprecated: false,
    });
  }

  private registerEsgFeatures() {
    this.register({
      key: 'esg.carbon_accounting',
      name: 'Carbon Accounting & Footprinting',
      description: 'Scope 1/2/3 emissions calculation, GHG protocol, science-based targets',
      category: FeatureCategory.ESG,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 0.50,
      default_metering_limit: 100,
      dependencies: [],
      conflicts: [],
      tags: ['esg', 'carbon', 'emissions', 'ghg', 'scope-3'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'esg.carbon_credits',
      name: 'Carbon Credit Marketplace',
      description: 'Buy/sell/retire carbon credits, project registry, verification, portfolio management',
      category: FeatureCategory.ESG,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_TRANSACTION,
      default_metering_rate: 0.25,
      default_metering_limit: 500,
      dependencies: ['esg.carbon_accounting', 'blockchain.tokenization'],
      conflicts: [],
      tags: ['esg', 'carbon-credits', 'marketplace', 'trading', 'retirement'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'esg.supplier_diversity',
      name: 'Supplier Diversity & Inclusion',
      description: 'Diversity tracking, certification management, spend analytics, Tier 2 reporting',
      category: FeatureCategory.ESG,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.NONE,
      default_metering_rate: 0,
      default_metering_limit: -1,
      dependencies: ['supply_chain.supplier_lifecycle'],
      conflicts: [],
      tags: ['esg', 'diversity', 'inclusion', 'certification', 'tier-2'],
      is_beta: false,
      is_deprecated: false,
    });

    this.register({
      key: 'esg.circular_economy',
      name: 'Circular Economy Platform',
      description: 'Material tracking, reuse/recycle programs, waste reduction, product passport',
      category: FeatureCategory.ESG,
      default_access_level: FeatureAccessLevel.WRITE,
      metering_type: MeteringType.PER_TRANSACTION,
      default_metering_rate: 0.10,
      default_metering_limit: 1000,
      dependencies: ['esg.carbon_accounting', 'blockchain.traceability'],
      conflicts: [],
      tags: ['esg', 'circular-economy', 'reuse', 'recycle', 'product-passport'],
      is_beta: true,
      is_deprecated: false,
    });

    this.register({
      key: 'esg.esg_reporting',
      name: 'ESG Reporting & Disclosure',
      description: 'GRI, SASB, TCFD, CSRD reporting frameworks, automated data collection',
      category: FeatureCategory.ESG,
      default_access_level: FeatureAccessLevel.ADMIN,
      metering_type: MeteringType.PER_REQUEST,
      default_metering_rate: 5,
      default_metering_limit: 50,
      dependencies: ['esg.carbon_accounting', 'esg.supplier_diversity'],
      conflicts: [],
      tags: ['esg', 'reporting', 'gri', 'sasb', 'tcfd', 'csrd'],
      is_beta: true,
      is_deprecated: false,
    });
  }

  // Public API methods
  getFeature(key: string): FeatureDefinition | undefined {
    return this.features.get(key);
  }

  getAllFeatures(): FeatureDefinition[] {
    return Array.from(this.features.values());
  }

  getFeaturesByCategory(category: FeatureCategory): FeatureDefinition[] {
    const keys = this.categoryIndex.get(category) || new Set();
    return Array.from(keys).map(key => this.features.get(key)!).filter(Boolean);
  }

  getCategories(): FeatureCategory[] {
    return Array.from(this.categoryIndex.keys());
  }

  validateDependencies(featureKey: string, enabledFeatures: Set<string>): { valid: boolean; missing: string[] } {
    const feature = this.features.get(featureKey);
    if (!feature) return { valid: false, missing: [`Unknown feature: ${featureKey}`] };
    const missing = feature.dependencies.filter(dep => !enabledFeatures.has(dep));
    return { valid: missing.length === 0, missing };
  }

  validateConflicts(featureKey: string, enabledFeatures: Set<string>): { valid: boolean; conflicts: string[] } {
    const feature = this.features.get(featureKey);
    if (!feature) return { valid: false, conflicts: [`Unknown feature: ${featureKey}`] };
    const conflicts = feature.conflicts.filter(conf => enabledFeatures.has(conf));
    return { valid: conflicts.length === 0, conflicts };
  }

  isBeta(featureKey: string): boolean {
    return this.features.get(featureKey)?.is_beta ?? false;
  }

  isDeprecated(featureKey: string): boolean {
    return this.features.get(featureKey)?.is_deprecated ?? false;
  }
}