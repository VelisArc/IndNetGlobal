import { useState, useCallback, useEffect, useRef } from 'react';
import { crossModuleIntelligenceApi, IntelligenceQuery, IntelligenceResponse, PredictiveInsight, AnomalyEvent, CrossModuleCorrelation, IntelligenceSubscription, ModelRegistry, IntelligenceHealth, RealTimeInsight } from '@/lib/api-client/cross-module-intelligence';

interface UseIntelligenceOptions {
  tenantId: string;
  autoRefresh?: boolean;
  refreshInterval?: number;
}

interface IntelligenceState {
  isLoading: boolean;
  error: string | null;
  lastQuery: IntelligenceQuery | null;
  lastResponse: IntelligenceResponse | null;
  insights: PredictiveInsight[];
  anomalies: AnomalyEvent[];
  correlations: CrossModuleCorrelation[];
  subscriptions: IntelligenceSubscription[];
  models: ModelRegistry[];
  health: IntelligenceHealth | null;
  realTimeInsights: RealTimeInsight[];
}

export function useCrossModuleIntelligence(options: UseIntelligenceOptions) {
  const { tenantId, autoRefresh = false, refreshInterval = 30000 } = options;
  
  const [state, setState] = useState<IntelligenceState>({
    isLoading: false,
    error: null,
    lastQuery: null,
    lastResponse: null,
    insights: [],
    anomalies: [],
    correlations: [],
    subscriptions: [],
    models: [],
    health: null,
    realTimeInsights: [],
  });

  const abortControllerRef = useRef<AbortController | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  const executeQuery = useCallback(async (query: IntelligenceQuery) => {
    if (!tenantId) return;
    
    abortControllerRef.current = new AbortController();
    
    setState(prev => ({ ...prev, isLoading: true, error: null }));
    
    try {
      const response = await crossModuleIntelligenceApi.queryIntelligence({
        ...query,
        tenantId,
      });
      
      setState(prev => ({
        ...prev,
        isLoading: false,
        lastQuery: query,
        lastResponse: response,
      }));
      
      return response;
    } catch (error: any) {
      setState(prev => ({
        ...prev,
        isLoading: false,
        error: error.message || 'Query failed',
      }));
      throw error;
    }
  }, [tenantId]);

  const analyzeCorrelation = useCallback(async (query: Omit<IntelligenceQuery, 'queryType'>) => {
    return executeQuery({ ...query, queryType: 'cross_module_correlation', tenantId });
  }, [executeQuery, tenantId]);

  const generatePredictions = useCallback(async (query: Omit<IntelligenceQuery, 'queryType'>) => {
    return executeQuery({ ...query, queryType: 'predictive_insight', tenantId });
  }, [executeQuery, tenantId]);

  const detectAnomalies = useCallback(async (query: Omit<IntelligenceQuery, 'queryType'>) => {
    return executeQuery({ ...query, queryType: 'anomaly_detection', tenantId });
  }, [executeQuery, tenantId]);

  const analyzeTrends = useCallback(async (query: Omit<IntelligenceQuery, 'queryType'>) => {
    return executeQuery({ ...query, queryType: 'trend_analysis', tenantId });
  }, [executeQuery, tenantId]);

  const runSimulation = useCallback(async (query: Omit<IntelligenceQuery, 'queryType'>) => {
    return executeQuery({ ...query, queryType: 'what_if_simulation', tenantId });
  }, [executeQuery, tenantId]);

  const rootCauseAnalysis = useCallback(async (query: Omit<IntelligenceQuery, 'queryType'>) => {
    return executeQuery({ ...query, queryType: 'root_cause_analysis', tenantId });
  }, [executeQuery, tenantId]);

  const generateOptimizations = useCallback(async (query: Omit<IntelligenceQuery, 'queryType'>) => {
    return executeQuery({ ...query, queryType: 'optimization_recommendation', tenantId });
  }, [executeQuery, tenantId]);

  const loadInsights = useCallback(async (limit = 50, module?: string) => {
    try {
      const { insights } = await crossModuleIntelligenceApi.getRecentInsights(limit, module);
      setState(prev => ({ ...prev, insights }));
    } catch (error: any) {
      setState(prev => ({ ...prev, error: error.message }));
    }
  }, []);

  const loadAnomalies = useCallback(async (limit = 50, severity?: string, module?: string) => {
    try {
      const { anomalies } = await crossModuleIntelligenceApi.getRecentAnomalies(limit, severity, module);
      setState(prev => ({ ...prev, anomalies }));
    } catch (error: any) {
      setState(prev => ({ ...prev, error: error.message }));
    }
  }, []);

  const loadCorrelations = useCallback(async (limit = 50, minStrength = 0.5) => {
    try {
      const { correlations } = await crossModuleIntelligenceApi.getRecentCorrelations(limit, minStrength);
      setState(prev => ({ ...prev, correlations }));
    } catch (error: any) {
      setState(prev => ({ ...prev, error: error.message }));
    }
  }, []);

  const loadSubscriptions = useCallback(async () => {
    try {
      const subscriptions = await crossModuleIntelligenceApi.getSubscriptions();
      setState(prev => ({ ...prev, subscriptions }));
    } catch (error: any) {
      setState(prev => ({ ...prev, error: error.message }));
    }
  }, []);

  const createSubscription = useCallback(async (subscription: Omit<IntelligenceSubscription, 'subscriptionId' | 'createdAt' | 'deliveryCount' | 'isActive' | 'lastDeliveredAt'>) => {
    try {
      const newSubscription = await crossModuleIntelligenceApi.createSubscription(subscription as any);
      setState(prev => ({ ...prev, subscriptions: [...prev.subscriptions, newSubscription] }));
      return newSubscription;
    } catch (error: any) {
      setState(prev => ({ ...prev, error: error.message }));
      throw error;
    }
  }, []);

  const updateSubscription = useCallback(async (subscriptionId: string, updates: Partial<IntelligenceSubscription>) => {
    try {
      const updated = await crossModuleIntelligenceApi.updateSubscription(subscriptionId, updates);
      setState(prev => ({
        ...prev,
        subscriptions: prev.subscriptions.map(s => s.subscriptionId === subscriptionId ? updated : s),
      }));
      return updated;
    } catch (error: any) {
      setState(prev => ({ ...prev, error: error.message }));
      throw error;
    }
  }, []);

  const deleteSubscription = useCallback(async (subscriptionId: string) => {
    try {
      await crossModuleIntelligenceApi.deleteSubscription(subscriptionId);
      setState(prev => ({
        ...prev,
        subscriptions: prev.subscriptions.filter(s => s.subscriptionId !== subscriptionId),
      }));
    } catch (error: any) {
      setState(prev => ({ ...prev, error: error.message }));
      throw error;
    }
  }, []);

  const loadModels = useCallback(async () => {
    try {
      const models = await crossModuleIntelligenceApi.getModels();
      setState(prev => ({ ...prev, models }));
    } catch (error: any) {
      setState(prev => ({ ...prev, error: error.message }));
    }
  }, []);

  const registerModel = useCallback(async (model: Omit<ModelRegistry, 'modelId' | 'createdAt' | 'updatedAt' | 'predictionCount' | 'lastPredictionAt' | 'trainedAt' | 'deployedAt'>) => {
    try {
      const newModel = await crossModuleIntelligenceApi.registerModel(model as any);
      setState(prev => ({ ...prev, models: [...prev.models, newModel] }));
      return newModel;
    } catch (error: any) {
      setState(prev => ({ ...prev, error: error.message }));
      throw error;
    }
  }, []);

  const deployModel = useCallback(async (modelId: string) => {
    try {
      const deployed = await crossModuleIntelligenceApi.deployModel(modelId);
      setState(prev => ({
        ...prev,
        models: prev.models.map(m => m.modelId === modelId ? deployed : m),
      }));
      return deployed;
    } catch (error: any) {
      setState(prev => ({ ...prev, error: error.message }));
      throw error;
    }
  }, []);

  const loadHealth = useCallback(async () => {
    try {
      const health = await crossModuleIntelligenceApi.getHealth();
      setState(prev => ({ ...prev, health }));
    } catch (error: any) {
      setState(prev => ({ ...prev, error: error.message }));
    }
  }, []);

  const connectRealTime = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    const eventSource = new EventSource(`/api/v1/intelligence/stream?tenantId=${tenantId}`);
    eventSourceRef.current = eventSource;

    eventSource.onmessage = (event) => {
      try {
        const insight = JSON.parse(event.data) as RealTimeInsight;
        setState(prev => ({
          ...prev,
          realTimeInsights: [insight, ...prev.realTimeInsights].slice(0, 100),
        }));
      } catch (e) {
        console.error('Failed to parse real-time insight:', e);
      }
    };

    eventSource.onerror = () => {
      setTimeout(() => connectRealTime(), 5000);
    };

    return () => {
      eventSource.close();
      eventSourceRef.current = null;
    };
  }, [tenantId]);

  useEffect(() => {
    if (autoRefresh) {
      const interval = setInterval(() => {
        loadHealth();
        loadInsights();
        loadAnomalies();
        loadCorrelations();
      }, refreshInterval);

      return () => clearInterval(interval);
    }
  }, [autoRefresh, refreshInterval, loadHealth, loadInsights, loadAnomalies, loadCorrelations]);

  useEffect(() => {
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  return {
    ...state,
    executeQuery,
    analyzeCorrelation,
    generatePredictions,
    detectAnomalies,
    analyzeTrends,
    runSimulation,
    rootCauseAnalysis,
    generateOptimizations,
    loadInsights,
    loadAnomalies,
    loadCorrelations,
    loadSubscriptions,
    createSubscription,
    updateSubscription,
    deleteSubscription,
    loadModels,
    registerModel,
    deployModel,
    loadHealth,
    connectRealTime,
    clearError: () => setState(prev => ({ ...prev, error: null })),
  };
}