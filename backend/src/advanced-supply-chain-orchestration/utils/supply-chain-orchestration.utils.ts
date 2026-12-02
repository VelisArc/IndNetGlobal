/**
 * Advanced Supply Chain Orchestration Utilities
 * Mathematical and optimization utilities for supply chain orchestration
 */

export class SupplyChainOrchestrationUtils {
  /**
   * Calculate network flow capacity between source and target nodes
   */
  static calculateNetworkFlowCapacity(
    sourceCapacity: number,
    targetCapacity: number,
    bottleneckCapacity: number,
    distanceFactor: number = 1,
  ): number {
    const theoreticalCapacity = Math.min(sourceCapacity, targetCapacity, bottleneckCapacity);
    return theoreticalCapacity * distanceFactor;
  }

  /**
   * Calculate lead time variability score (0-100)
   */
  static calculateLeadTimeVariabilityScore(
    leadTimes: number[],
    meanLeadTime: number,
  ): number {
    if (leadTimes.length < 2) return 100;
    
    const variance = leadTimes.reduce((sum, lt) => sum + Math.pow(lt - meanLeadTime, 2), 0) / leadTimes.length;
    const stdDev = Math.sqrt(variance);
    const cv = meanLeadTime > 0 ? stdDev / meanLeadTime : 0;
    
    // Convert to 0-100 score (lower CV = higher score)
    return Math.max(0, 100 - Math.min(100, cv * 100));
  }

  /**
   * Calculate supply chain risk score
   */
  static calculateSupplyChainRiskScore(
    disruptionLikelihood: number, // 0-100
    financialExposure: number, // monetary value
    maxExposure: number, // normalization factor
    recoveryTime: number, // days
    maxRecoveryTime: number = 365, // normalization factor
  ): number {
    const financialRisk = maxExposure > 0 ? (financialExposure / maxExposure) * 100 : 0;
    const recoveryRisk = Math.min(100, (recoveryTime / maxRecoveryTime) * 100);
    
    // Weighted combination
    return (disruptionLikelihood * 0.4) + (financialRisk * 0.4) + (recoveryRisk * 0.2);
  }

  /**
   * Multi-objective optimization scoring
   */
  static scoreOptimizationScenario(
    cost: number,
    time: number,
    sustainability: number,
    risk: number,
    weights: { cost: number; time: number; sustainability: number; risk: number } = {
      cost: 0.35,
      time: 0.25,
      sustainability: 0.2,
      risk: 0.2,
    },
    maxValues: { cost: number; time: number; sustainability: number; risk: number },
  ): number {
    const normalizedCost = maxValues.cost > 0 ? 100 - (cost / maxValues.cost) * 100 : 100;
    const normalizedTime = maxValues.time > 0 ? 100 - (time / maxValues.time) * 100 : 100;
    const normalizedSustainability = sustainability; // Already 0-100
    const normalizedRisk = maxValues.risk > 0 ? 100 - (risk / maxValues.risk) * 100 : 100;

    return (
      normalizedCost * weights.cost +
      normalizedTime * weights.time +
      normalizedSustainability * weights.sustainability +
      normalizedRisk * weights.risk
    );
  }

  /**
   * Monte Carlo simulation for disruption scenarios
   */
  static simulateDisruptionScenario(
    baseParameters: SimulationParameters,
    iterations: number = 1000,
  ): SimulationResult {
    const results: ScenarioMetrics[] = [];
    
    for (let i = 0; i < iterations; i++) {
      const disruptionProb = this.randomNormal(
        baseParameters.meanDisruptionLikelihood,
        baseParameters.disruptionStdDev,
      );
      
      const supplierRisk = this.randomNormal(
        baseParameters.meanSupplierRisk,
        baseParameters.supplierRiskStdDev,
      );
      
      const demandFactor = this.randomNormal(1, 0.15);
      const supplyFactor = this.randomNormal(1, 0.1);
      
      const totalCost = baseParameters.baseCost * demandFactor * supplyFactor * (1 + disruptionProb / 100);
      
      results.push({
        disruptionLikelihood: Math.max(0, Math.min(100, disruptionProb)),
        supplierRisk: Math.max(0, Math.min(100, supplierRisk)),
        totalCost,
        demandFactor,
        supplyFactor,
      });
    }
    
    return this.aggregateSimulationResults(results);
  }

  /**
   * Random number generation from normal distribution
   */
  private static randomNormal(mean: number, stdDev: number): number {
    const u1 = Math.random();
    const u2 = Math.random();
    const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    return mean + stdDev * z;
  }

  /**
   * Aggregate simulation results
   */
  private static aggregateSimulationResults(results: ScenarioMetrics[]): SimulationResult {
    const totalCostAvg = results.reduce((sum, r) => sum + r.totalCost, 0) / results.length;
    const disruptionAvg = results.reduce((sum, r) => sum + r.disruptionLikelihood, 0) / results.length;
    const riskAvg = results.reduce((sum, r) => sum + r.supplierRisk, 0) / results.length;
    
    const costStdDev = Math.sqrt(
      results.reduce((sum, r) => sum + Math.pow(r.totalCost - totalCostAvg, 2), 0) / results.length
    );
    
    return {
      scenarioCount: results.length,
      totalCost: {
        mean: totalCostAvg,
        stdDev: costStdDev,
        p5: this.percentile(results.map(r => r.totalCost), 5),
        p50: this.percentile(results.map(r => r.totalCost), 50),
        p95: this.percentile(results.map(r => r.totalCost), 95),
      },
      disruptionLikelihood: {
        mean: disruptionAvg,
        stdDev: Math.sqrt(
          results.reduce((sum, r) => sum + Math.pow(r.disruptionLikelihood - disruptionAvg, 2), 0) / results.length
        ),
      },
      supplierRisk: {
        mean: riskAvg,
        stdDev: Math.sqrt(
          results.reduce((sum, r) => sum + Math.pow(r.supplierRisk - riskAvg, 2), 0) / results.length
        ),
      },
    };
  }

  /**
   * Calculate percentile
   */
  private static percentile(arr: number[], p: number): number {
    const sorted = [...arr].sort((a, b) => a - b);
    const index = (p / 100) * (sorted.length - 1);
    const lower = Math.floor(index);
    const upper = Math.ceil(index);
    const weight = index - lower;
    return sorted[lower] * (1 - weight) + sorted[upper] * weight;
  }

  /**
   * Build supply chain network graph
   */
  static buildNetworkGraph(
    nodes: NetworkNode[],
    edges: NetworkEdge[],
  ): NetworkGraph {
    return {
      nodes: new Map(nodes.map(n => [n.id, n])),
      edges: edges.map(e => ({
        ...e,
        source: edges.find(x => x.id === e.source)?.target || '',
        target: edges.find(x => x.id === e.target)?.source || '',
      })),
      adjacency: this.buildAdjacencyList(nodes, edges),
    };
  }

  private static buildAdjacencyList(nodes: NetworkNode[], edges: NetworkEdge[]): Map<string, string[]> {
    const adjacency = new Map<string, string[]>();
    nodes.forEach(n => adjacency.set(n.id, []));
    edges.forEach(e => {
      const sourceNode = nodes.find(n => n.id === e.source);
      const targetNode = nodes.find(n => n.id === e.target);
      if (sourceNode && targetNode) {
        const targets = adjacency.get(sourceNode.id) || [];
        adjacency.set(sourceNode.id, [...targets, targetNode.id]);
      }
    });
    return adjacency;
  }

  /**
   * Calculate critical path in supply chain
   */
  static calculateCriticalPath(
    startNode: string,
    endNode: string,
    graph: NetworkGraph,
  ): CriticalPathResult {
    const visits: Set<string> = new Set();
    const path: string[] = [];
    const durations: number[] = [];
    
    const dfs = (current: string): boolean => {
      if (current === endNode) {
        path.push(current);
        const node = graph.nodes.get(current);
        durations.push(node?.processingTime || 0);
        return true;
      }
      
      if (visits.has(current)) return false;
      visits.add(current);
      
      const neighbors = graph.adjacency.get(current) || [];
      for (const neighbor of neighbors) {
        if (dfs(neighbor)) {
          path.push(current);
          const node = graph.nodes.get(current);
          durations.push(node?.processingTime || 0);
          return true;
        }
      }
      
      visits.delete(current);
      return false;
    };
    
    dfs(startNode);
    
    return {
      path: path.reverse(),
      totalDuration: durations.reduce((sum, d) => sum + d, 0),
      criticalityScore: this.calculateNodeCriticality(path, graph),
    };
  }

  private static calculateNodeCriticality(path: string[], graph: NetworkGraph): number {
    if (path.length === 0) return 0;
    
    // Calculate how many alternative paths exist
    let criticalEdges = 0;
    
    path.forEach((nodeId, index) => {
      if (index === 0) return;
      const predecessors = graph.adjacency.entries();
      for (const [predId, successors] of predecessors) {
        if (successors.includes(nodeId) && !path.includes(predId)) {
          criticalEdges++;
        }
      }
    });
    
    // More critical = fewer alternatives
    return 100 - Math.min(100, criticalEdges * 10);
  }

  /**
   * Generate supply disruption scenario
   */
  static generateDisruptionScenario(
    nodes: NetworkNode[],
    disruption: DisruptionScenario,
  ): DisruptionImpact {
    const affectedNodes = new Set<string>();
    const impactedEdges: string[] = [];
    
    if (disruption.propagation) {
      // BFS to propagate disruption
      const queue: string[] = [...disruption.affectedNodes];
      const visited = new Set<string>();
      
      while (queue.length > 0) {
        const current = queue.shift()!;
        if (visited.has(current)) continue;
        visited.add(current);
        affectedNodes.add(current);
        
        const neighbors = this.getAffectedNeighbors(current, nodes, disruption.maxHops ?? disruption.propagation.maxHops);
        neighbors.forEach(n => {
          if (!visited.has(n.id) && Math.random() < disruption.propagation.probability) {
            queue.push(n.id);
          }
        });
      }
    } else {
      disruption.affectedNodes.forEach(id => affectedNodes.add(id));
    }
    
    // Calculate edge impacts
    nodes.forEach(node => {
      if (affectedNodes.has(node.id)) {
        // Add incident edges
        nodes.forEach(other => {
          if (!affectedNodes.has(other.id)) {
            // Edge would be impacted
            if (Math.random() < 0.5) {
              impactedEdges.push(`${node.id}-${other.id}`);
            }
          }
        });
      }
    });
    
    return {
      affectedNodes: Array.from(affectedNodes),
      impactedEdges,
      propagated: disruption.propagation !== undefined,
      estimatedRecoveryTime: disruption.recoveryTimeHours ? disruption.recoveryTimeHours : 24,
    };
  }

  private static getAffectedNeighbors(
    nodeId: string,
    nodes: NetworkNode[],
    maxHops: number,
  ): NetworkNode[] {
    // Simplified - in real implementation would use graph traversal
    return nodes.filter(n => n.id !== nodeId && Math.random() > 0.7);
  }
}

export interface SimulationParameters {
  meanDisruptionLikelihood: number;
  disruptionStdDev: number;
  meanSupplierRisk: number;
  supplierRiskStdDev: number;
  baseCost: number;
}

export interface SimulationResult {
  scenarioCount: number;
  totalCost: { mean: number; stdDev: number; p5: number; p50: number; p95: number };
  disruptionLikelihood: { mean: number; stdDev: number };
  supplierRisk: { mean: number; stdDev: number };
}

export interface ScenarioMetrics {
  disruptionLikelihood: number;
  supplierRisk: number;
  totalCost: number;
  demandFactor: number;
  supplyFactor: number;
}

export interface NetworkNode {
  id: string;
  name: string;
  type: string;
  processingTime: number;
  capacity: number;
}

export interface NetworkEdge {
  id: string;
  source: string;
  target: string;
  capacity: number;
  cost: number;
}

export interface NetworkGraph {
  nodes: Map<string, NetworkNode>;
  edges: NetworkEdge[];
  adjacency: Map<string, string[]>;
}

export interface CriticalPathResult {
  path: string[];
  totalDuration: number;
  criticalityScore: number;
}

export interface DisruptionScenario {
  affectedNodes: string[];
  maxHops?: number;
  propagation?: {
    maxHops: number;
    probability: number;
  };
  recoveryTimeHours?: number;
}

export interface DisruptionImpact {
  affectedNodes: string[];
  impactedEdges: string[];
  propagated: boolean;
  estimatedRecoveryTime: number;
}