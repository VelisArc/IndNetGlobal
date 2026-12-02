/**
 * Shared risk enums live in their own module so entities can reference them
 * without a circular import between the risk, indicator and assessment files.
 */
export enum RiskCategory {
  SUPPLIER_PERFORMANCE = 'supplier_performance',
  SUPPLIER_FINANCIAL = 'supplier_financial',
  SUPPLIER_COMPLIANCE = 'supplier_compliance',
  CREDIT = 'credit',
  MARKET_PRICE = 'market_price',
  CURRENCY = 'currency',
  INTEREST_RATE = 'interest_rate',
  COMMODITY = 'commodity',
  DEMAND = 'demand',
  SUPPLY = 'supply',
  LOGISTICS = 'logistics',
  OPERATIONAL = 'operational',
  QUALITY = 'quality',
  REGULATORY = 'regulatory',
  LEGAL = 'legal',
  TECHNOLOGY = 'technology',
  CYBERSECURITY = 'cybersecurity',
  ENVIRONMENTAL = 'environmental',
  ESG = 'esg',
  GEOPOLITICAL = 'geopolitical',
  WEATHER = 'weather',
  PANDEMIC = 'pandemic',
  LABOR = 'labor',
  COUNTERPARTY = 'counterparty',
  FRAUD = 'fraud',
  REPUTATIONAL = 'reputational',
  CONCENTRATION = 'concentration',
  CUSTOM = 'custom',
}

export enum RiskSeverityBand {
  NEGLIGIBLE = 'negligible',
  LOW = 'low',
  MODERATE = 'moderate',
  ELEVATED = 'elevated',
  HIGH = 'high',
  SEVERE = 'severe',
}

export enum RiskTier {
  TIER_1 = 'tier_1',
  TIER_2 = 'tier_2',
  TIER_3 = 'tier_3',
  TIER_4 = 'tier_4',
}

export enum RiskTrendDirection {
  IMPROVING = 'improving',
  STABLE = 'stable',
  WORSENING = 'worsening',
  VOLATILE = 'volatile',
}

export enum RiskStatus {
  MONITORING = 'monitoring',
  ACTIVE = 'active',
  ESCALATED = 'escalated',
  MITIGATING = 'mitigating',
  CONTAINED = 'contained',
  RESOLVED = 'resolved',
  ARCHIVED = 'archived',
}