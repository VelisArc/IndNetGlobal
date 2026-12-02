/**
 * Risk Radar API Client
 */

import { APIClient } from './client';
import type { APIClientConfig } from './client';

export interface RiskEvent {
  id: string;
  category: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  status: 'active' | 'mitigating' | 'resolved';
  createdAt: string;
  predictedImpact: number;
  mitigationPlan: string;
  responsibleTeam: string;
  description?: string;
  affectedEntities?: string[];
  timeline?: RiskTimeline[];
}

export interface RiskTimeline {
  timestamp: string;
  status: 'detected' | 'escalated' | 'mitigating' | 'resolved';
  actionTaken: string;
  performedBy?: string;
}

export interface EarlyWarning {
  id: string;
  type: 'supplier' | 'market' | 'operational' | 'financial' | 'regulatory' | 'geo-political';
  confidence: number;
  timeframe: 'immediate' | 'short_term' | 'medium_term' | 'long_term';
  description: string;
  affectedEntities: string[];
  recommendedActions: string[];
  createdAt?: string;
}

export interface RiskCategory {
  id: string;
  name: string;
  description: string;
  riskScore: number;
  trend: number;
  status: 'critical' | 'high' | 'medium' | 'low';
  indicators: Indicator[];
}

export interface Indicator {
  id: string;
  name: string;
  value: number;
  threshold: number;
  unit: string;
  trend: number;
  riskImpact: number;
}

export interface RiskMetric {
  name: string;
  value: number;
  previousValue: number;
  unit: string;
  trend: 'up' | 'down' | 'stable';
  color: string;
}

export interface Threat {
  id: string;
  name: string;
  category: 'supplier' | 'geopolitical' | 'natural_disaster' | 'cyber' | 'market' | 'regulatory';
  probability: number;
  impact: number;
  riskScore: number;
  affectedRegions?: string[];
  affectedIndustries?: string[];
  description: string;
  mitigationStrategies: string[];
  timeline: 'immediate' | 'short_term' | 'medium_term' | 'long_term';
  source?: string;
  lastUpdated?: string;
}

export interface RiskDashboardData {
  overview: {
    overallRiskScore: number;
    riskTrend: number;
    activeEvents: number;
    resolvedRecent: number;
  };
  metrics: RiskMetric[];
  categories: RiskCategory[];
  events: RiskEvent[];
  warnings: EarlyWarning[];
  threats: Threat[];
}

export interface RiskFilters {
  category?: string;
  severity?: string[];
  status?: string[];
  timeframe?: '24h' | '7d' | '30d' | '90d';
  search?: string;
}

export class RiskRadarAPI {
  private client: APIClient;

  constructor(baseURL: string, config?: Partial<APIClientConfig>) {
    this.client = new APIClient({
      baseURL,
      ...config,
    });
  }

  // Get risk dashboard data
  async getDashboard(filters?: RiskFilters): Promise<RiskDashboardData> {
    const params = this.buildFilters(filters);
    return this.client.get<RiskDashboardData>('/private/risk-radar/dashboard', { params });
  }

  // Get risk events
  async getEvents(filters?: RiskFilters): Promise<RiskEvent[]> {
    const params = this.buildFilters(filters);
    return this.client.get<RiskEvent[]>('/private/risk-radar/events', { params });
  }

  // Get single risk event
  async getEvent(id: string): Promise<RiskEvent> {
    return this.client.get<RiskEvent>(`/private/risk-radar/events/${id}`);
  }

  // Acknowledge/resolve event
  async updateEventStatus(id: string, status: 'mitigating' | 'resolved'): Promise<RiskEvent> {
    return this.client.patch<RiskEvent>(`/private/risk-radar/events/${id}`, { status });
  }

  // Get early warnings
  async getWarnings(type?: string, timeframe?: string): Promise<EarlyWarning[]> {
    const params: Record<string, string> = {};
    if (type) params.type = type;
    if (timeframe) params.timeframe = timeframe;
    return this.client.get<EarlyWarning[]>('/private/risk-radar/warnings', { params });
  }

  // Get risk categories
  async getCategories(): Promise<RiskCategory[]> {
    return this.client.get<RiskCategory[]>('/private/risk-radar/categories');
  }

  // Get threats
  async getThreats(category?: string, timeframe?: string): Promise<Threat[]> {
    const params: Record<string, string> = {};
    if (category) params.category = category;
    if (timeframe) params.timeframe = timeframe;
    return this.client.get<Threat[]>('/private/risk-radar/threats', { params });
  }

  // Get threat by ID
  async getThreat(id: string): Promise<Threat> {
    return this.client.get<Threat>(`/private/risk-radar/threats/${id}`);
  }

  // Get risk metrics
  async getMetrics(timeframe: '24h' | '7d' | '30d' = '7d'): Promise<RiskMetric[]> {
    return this.client.get<RiskMetric[]>(`/private/risk-radar/metrics?timeframe=${timeframe}`);
  }

  // Create risk mitigation plan
  async createMitigationPlan(eventId: string, actions: string[]): Promise<RiskEvent> {
    return this.client.patch<RiskEvent>(`/private/risk-radar/events/${eventId}/mitigation`, { actions });
  }

  // Get supplier risk score
  async getSupplierRisk(supplierId: string): Promise<RiskCategory> {
    return this.client.get<RiskCategory>(`/private/risk-radar/suppliers/${supplierId}`);
  }

  // Get supplier risk events
  async getSupplierEvents(supplierId: string): Promise<RiskEvent[]> {
    return this.client.get<RiskEvent[]>(`/private/risk-radar/suppliers/${supplierId}/events`);
  }

  // Export risk data
  async exportRiskData(format: 'json' | 'csv' = 'json'): Promise<Blob> {
    return this.client.download(`/private/risk-radar/export?format=${format}`);
  }

  private buildFilters(filters?: RiskFilters): Record<string, any> {
    if (!filters) return {};
    
    const params: Record<string, any> = {};
    
    if (filters.category) params.category = filters.category;
    if (filters.severity?.length) params.severity = filters.severity.join(',');
    if (filters.status?.length) params.status = filters.status.join(',');
    if (filters.timeframe) params.timeframe = filters.timeframe;
    if (filters.search) params.search = filters.search;
    
    return params;
  }
}

// Export singleton instance
export const riskRadarAPI = new RiskRadarAPI(
  typeof window !== 'undefined' 
    ? window.location.origin 
    : 'http://localhost:3001',
  {
    credentials: {
      accessToken: typeof window !== 'undefined' ? localStorage.getItem('accessToken') || undefined : undefined,
    },
  }
);

export default RiskRadarAPI;