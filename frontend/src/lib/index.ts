// Barrel for the shared frontend library.
//
// Several modules legitimately expose the same symbol name (for example
// `WorkflowDefinition` exists in both the typed API client and the workflow
// authoring engine, and `Notification` exists in both the shared types and the
// notification centre). Re-exporting those with `export *` made the barrel
// ambiguous and broke every consumer of it, so the overlapping modules are
// exposed as namespaces instead. Import the concrete module path
// (`@/lib/workflow`, `@/lib/notifications/center`, ...) when you need a single
// symbol.

export * from './api';
export * from './types';
export * from './utils';
export * from './logger';
export * from './config';
export * from './query-client';
export * from './hooks/useQuery';
export * from './hooks/useInfiniteQuery';

export * as aiAssistant from './ai/assistant';
export * as aiEngine from './ai/engine';
export * as batchProcessing from './ai/batch-processing';

export * as supplierScorecard from './supplier-scorecard';

export * as automationEngine from './automation/engine';

export * as featureTargeting from './feature-targeting';

export * as financialClose from './financial-close';

export * as sustainability from './esg/sustainability';

export * as documentManagement from './documents/management';

export * as advancedSearch from './search/advanced';

export * as integrationMarketplace from './integrations/marketplace';

export * as pwa from './pwa/mobile';

export * as i18n from './i18n';

export * as notificationCenter from './notifications/center';

export * as workflow from './workflow';

export * from './admin-access';
export * from './account-access';
export * from './country-codes';
export * from './feedback-categories';
export * from './health-proxy';
export * from './inbound';
export * from './public-plans';
export * from './razorpay';
export * from './realtime';
export * from './role-labels';
export * from './seller-onboarding';
export * from './site-origin';
export * from './export-csv';
export * from './catalog-options';
export * as supplyChainOrchestration from './supply-chain-orchestration';

export * as aiModelRegistry from './ai-model-registry';

export * as aiModelRegistryEnhanced from './ai-model-registry/enhanced-api';

export * as aiModelRegistryExt from './ai-model-registry-ext';

export * as aiMlPlatform from './ai-ml-platform';
export * as eventStreamingPlatform from './event-streaming-platform';
export * as retailCommerce from './retail-commerce';
export * as aiAgentExecutionEngine from './ai-agent-execution-engine';

// AI Agent Swarm - Distributed multi-agent orchestration with consensus-based decision making
export * as aiAgentSwarm from './ai-agent-swarm';

export * as contractRenewal from './contract-renewal';
export * as operationsCommandCenter from './operations-command-center';

// Advanced IAM - Role Templates, Permission Policies, JIT Access, Session Analytics
export * as advancedIam from './advanced-iam';

// API Gateway - Routes, Keys, Versioning, Analytics
export * as apiGateway from './api-gateway';

// Risk Radar & Early Warning System
export * as riskRadar from './risk-radar';

// Forecasting & Demand Planning
export * as forecastingClient from './forecasting-client';

// Auto Replenishment Intelligence
export * as autoReplenishment from './auto-replenishment';

// Inventory Analytics
export * as inventoryAnalytics from './inventory-analytics';

// Supplier Intelligence
export * as supplierIntelligence from './supplier-intelligence';

// Spend Analytics
export * as spendAnalytics from './spend-analytics';

// Warehouse Management & Operations
export * as warehouseManagement from './warehouse-management';

// New Module Exports
export * as businessContinuity from './api-client/business-continuity';
export * as payroll from './api-client/payroll';
export * as fpna from './api-client/fpna';
export * as cloudFinops from './api-client/cloud-finops';
export * as aiRedTeaming from './api-client/ai-red-teaming';
export * as dataProductMarketplace from './api-client/data-product-marketplace';

// MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-08 -- New Backend Modules
export * as priceWaterfall from './price-waterfall';
export * as mroSpareParts from './mro-spare-parts';
export * as delegationAuthority from './delegation-authority';
export * as revenueLeakage from './revenue-leakage';
