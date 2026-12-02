'use client';

import React, { createContext, useContext, ReactNode } from 'react';
import { controlTowerAPI, ControlTowerAPI, AIDecisionIntelligenceAPI, aiDecisionIntelligenceAPI, RiskRadarAPI, riskRadarAPI } from '@/lib/api-client';

export interface APIContextValue {
  controlTower: ControlTowerAPI;
  aiDecisionIntelligence: AIDecisionIntelligenceAPI;
  riskRadar: RiskRadarAPI;
}

const APIContext = createContext<APIContextValue | null>(null);

export function APIProvider({ children }: { children: ReactNode }) {
  const value: APIContextValue = {
    controlTower: controlTowerAPI,
    aiDecisionIntelligence: aiDecisionIntelligenceAPI,
    riskRadar: riskRadarAPI,
  };

  return (
    <APIContext.Provider value={value}>
      {children}
    </APIContext.Provider>
  );
}

export function useAPI() {
  const context = useContext(APIContext);
  if (!context) {
    throw new Error('useAPI must be used within an APIProvider');
  }
  return context;
}

// Individual hooks for each API client
export function useControlTower() {
  const context = useContext(APIContext);
  if (!context) {
    throw new Error('useControlTower must be used within an APIProvider');
  }
  return context.controlTower;
}

export function useAIDecisionIntelligence() {
  const context = useContext(APIContext);
  if (!context) {
    throw new Error('useAIDecisionIntelligence must be used within an APIProvider');
  }
  return context.aiDecisionIntelligence;
}

export function useRiskRadar() {
  const context = useContext(APIContext);
  if (!context) {
    throw new Error('useRiskRadar must be used within an APIProvider');
  }
  return context.riskRadar;
}