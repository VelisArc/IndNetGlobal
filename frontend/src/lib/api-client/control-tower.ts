/**
 * Supply Chain Control Tower API Client
 */

import { APIClient } from './client';
import type { APIClientConfig } from './client';

export interface Shipment {
  id: string;
  trackingNumber: string;
  carrier: string;
  origin: string;
  destination: string;
  status: 'in_transit' | 'delivered' | 'delayed' | 'exception' | 'pending' | 'out_for_delivery';
  eta: string;
  actualDelivery?: string;
  currentLocation: string;
  temperature?: number;
  humidity?: number;
  shockEvents: number;
  value: number;
  weight: number;
  volume: number;
  mode: 'air' | 'ocean' | 'road' | 'rail' | 'multimodal';
  priority: 'standard' | 'expedited' | 'critical';
  alerts?: ShipmentAlert[];
  milestones?: Milestone[];
  documents?: ShipmentDocument[];
}

export interface ShipmentAlert {
  id: string;
  type: 'delay' | 'temperature' | 'shock' | 'security' | 'customs' | 'documentation' | 'route_deviation';
  severity: 'critical' | 'high' | 'medium' | 'low';
  message: string;
  timestamp: string;
  acknowledged: boolean;
  location?: string;
}

export interface Milestone {
  id: string;
  name: string;
  location: string;
  plannedTime: string;
  actualTime?: string;
  status: 'completed' | 'in_progress' | 'pending' | 'delayed';
  type: 'pickup' | 'departure' | 'arrival' | 'customs' | 'delivery' | 'handoff';
}

export interface ShipmentDocument {
  id: string;
  name: string;
  type: 'bill_of_lading' | 'commercial_invoice' | 'packing_list' | 'certificate_of_origin' | 'customs_declaration' | 'insurance';
  status: 'pending' | 'submitted' | 'approved' | 'rejected' | 'expired';
  url?: string;
  expiryDate?: string;
}

export interface RiskAssessment {
  shipmentId: string;
  overallRisk: 'critical' | 'high' | 'medium' | 'low';
  riskFactors: RiskFactor[];
  predictedDelay: number;
  confidenceScore: number;
  recommendations: string[];
}

export interface RiskFactor {
  category: string;
  impact: 'critical' | 'high' | 'medium' | 'low';
  probability: number;
  description: string;
  mitigation: string;
}

export interface KPIMetrics {
  onTimeDelivery: number;
  avgTransitTime: number;
  costPerShipment: number;
  damageRate: number;
  exceptionRate: number;
  carbonFootprint: number;
  carrierPerformance: CarrierPerformance[];
  lanePerformance: LanePerformance[];
}

export interface CarrierPerformance {
  carrier: string;
  onTimeRate: number;
  avgTransitDays: number;
  costPerKg: number;
  damageRate: number;
  claimRate: number;
  communicationScore: number;
  totalShipments: number;
}

export interface LanePerformance {
  lane: string;
  volume: number;
  onTimeRate: number;
  avgCost: number;
  avgTransitDays: number;
  riskScore: number;
}

export interface NetworkNode {
  id: string;
  name: string;
  type: 'warehouse' | 'port' | 'airport' | 'distribution_center' | 'cross_dock' | 'supplier' | 'customer' | 'hub';
  location: { lat: number; lng: number };
  status: 'operational' | 'degraded' | 'down' | 'maintenance';
  throughput: number;
  capacity: number;
  utilization: number;
  alerts: number;
}

export interface WeatherAlert {
  id: string;
  location: string;
  type: 'storm' | 'hurricane' | 'flood' | 'snow' | 'heat' | 'wind' | 'fog' | 'ice';
  severity: 'extreme' | 'severe' | 'moderate' | 'minor';
  startTime: string;
  endTime: string;
  description: string;
  affectedLanes: string[];
}

export interface CustomsAlert {
  id: string;
  port: string;
  country: string;
  type: 'inspection' | 'documentation' | 'duty' | 'regulation_change' | 'strike' | 'system_outage';
  severity: 'critical' | 'high' | 'medium' | 'low';
  description: string;
  estimatedDelay: string;
  shipmentsAffected: number;
}

export interface ControlTowerFilters {
  status?: string[];
  mode?: string[];
  priority?: string[];
  carriers?: string[];
  lanes?: string[];
  riskLevel?: string[];
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}

export class ControlTowerAPI {
  private client: APIClient;

  constructor(baseURL: string, config?: Partial<APIClientConfig>) {
    this.client = new APIClient({
      baseURL,
      ...config,
    });
  }

  // Get shipments with optional filters
  async getShipments(filters?: ControlTowerFilters): Promise<Shipment[]> {
    const params = this.buildFilters(filters);
    return this.client.get<Shipment[]>('/private/control-tower/shipments', { params });
  }

  // Get single shipment by ID
  async getShipment(id: string): Promise<Shipment> {
    return this.client.get<Shipment>(`/private/control-tower/shipments/${id}`);
  }

  // Get risk assessment for a shipment
  async getShipmentRisk(id: string): Promise<RiskAssessment> {
    return this.client.get<RiskAssessment>(`/private/control-tower/shipments/${id}/risk`);
  }

  // Get all risk assessments (filtered)
  async getRiskAssessments(filters?: ControlTowerFilters): Promise<RiskAssessment[]> {
    const params = this.buildFilters(filters);
    return this.client.get<RiskAssessment[]>('/private/control-tower/risk-assessments', { params });
  }

  // Get KPI metrics
  async getKPIs(timeRange: '24h' | '7d' | '30d' | '90d' = '7d'): Promise<KPIMetrics> {
    return this.client.get<KPIMetrics>(`/private/control-tower/kpis?timeRange=${timeRange}`);
  }

  // Get network nodes
  async getNetworkNodes(): Promise<NetworkNode[]> {
    return this.client.get<NetworkNode[]>('/private/control-tower/network');
  }

  // Get weather alerts
  async getWeatherAlerts(): Promise<WeatherAlert[]> {
    return this.client.get<WeatherAlert[]>('/private/control-tower/weather-alerts');
  }

  // Get customs alerts
  async getCustomsAlerts(): Promise<CustomsAlert[]> {
    return this.client.get<CustomsAlert[]>('/private/control-tower/customs-alerts');
  }

  // Acknowledge alert
  async acknowledgeAlert(shipmentId: string, alertId: string): Promise<void> {
    await this.client.patch(`/private/control-tower/shipments/${shipmentId}/alerts/${alertId}`, {
      acknowledged: true,
    });
  }

  // Export shipment data
  async exportShipments(format: 'json' | 'csv' = 'json', filters?: ControlTowerFilters): Promise<Blob> {
    const params = { ...this.buildFilters(filters), format };
    return this.client.download(`/private/control-tower/shipments/export`, undefined, params);
  }

  // Force refresh data
  async refresh(): Promise<void> {
    await this.client.post('/private/control-tower/refresh');
  }

  private buildFilters(filters?: ControlTowerFilters): Record<string, any> {
    if (!filters) return {};
    
    const params: Record<string, any> = {};
    
    if (filters.status?.length) params.status = filters.status.join(',');
    if (filters.mode?.length) params.mode = filters.mode.join(',');
    if (filters.priority?.length) params.priority = filters.priority.join(',');
    if (filters.carriers?.length) params.carriers = filters.carriers.join(',');
    if (filters.lanes?.length) params.lanes = filters.lanes.join(',');
    if (filters.riskLevel?.length) params.riskLevel = filters.riskLevel.join(',');
    if (filters.search) params.search = filters.search;
    if (filters.dateFrom) params.dateFrom = filters.dateFrom;
    if (filters.dateTo) params.dateTo = filters.dateTo;
    
    return params;
  }
}

// Export singleton instance
export const controlTowerAPI = new ControlTowerAPI(
  typeof window !== 'undefined' 
    ? window.location.origin 
    : 'http://localhost:3001',
  {
    credentials: {
      accessToken: typeof window !== 'undefined' ? localStorage.getItem('accessToken') || undefined : undefined,
    },
  }
);

export default ControlTowerAPI;