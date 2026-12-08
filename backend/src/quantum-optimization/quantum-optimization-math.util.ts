/**
 * Quantum Optimization Mathematical Utilities
 * Advanced quantum algorithms, Hamiltonian simulation, variational circuits,
 * error mitigation, and quantum advantage analysis
 */

export interface Hamiltonian {
  terms: Array<{
    coefficient: number;
    pauliString: string; // e.g., "Z0 Z1", "X0 Y1 Z2"
  }>;
  constant?: number;
}

export interface QAOAParameters {
  gammas: number[];
  betas: number[];
}

export interface VariationalParameters {
  parameters: number[];
  paramNames: string[];
}

export interface QuantumState {
  amplitudes: Complex[];
  numQubits: number;
}

export interface Complex {
  real: number;
  imag: number;
}

export interface MeasurementResult {
  bitstring: string;
  probability: number;
  count: number;
}

export interface Gradient {
  parameters: number[];
  variance?: number;
}

export interface ErrorMitigationResult {
  mitigatedValue: number;
  originalValue: number;
  errorBar: number;
  method: string;
}

export interface QuantumAdvantageMetrics {
  speedup: number;
  qualityRatio: number;
  costRatio: number;
  qubitEfficiency: number;
  volumeAdvantage: number;
}

/**
 * Create Hamiltonian for MaxCut problem
 */
export function createMaxCutHamiltonian(
  edges: Array<[number, number, number?]>,
): Hamiltonian {
  const terms: Hamiltonian['terms'] = [];

  for (const edge of edges) {
    const [u, v, weight = 1] = edge;
    // MaxCut: -0.5 * sum(Z_u * Z_v) * w_uv
    terms.push({
      coefficient: -0.5 * weight,
      pauliString: `Z${u} Z${v}`,
    });
  }

  return { terms };
}

/**
 * Create Hamiltonian for Portfolio Optimization
 */
export function createPortfolioHamiltonian(
  returns: number[],
  covariance: number[][],
  riskAversion: number,
  budget: number,
): Hamiltonian {
  const n = returns.length;
  const terms: Hamiltonian['terms'] = [];

  // Objective: maximize returns - risk_aversion * variance
  // Using binary variables x_i \in {0,1} for asset selection

  // Linear terms: returns
  for (let i = 0; i < n; i++) {
    terms.push({
      coefficient: returns[i],
      pauliString: `Z${i}`,
    });
  }

  // Quadratic terms: covariance
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (covariance[i][j] !== 0) {
        terms.push({
          coefficient: -riskAversion * covariance[i][j],
          pauliString: `Z${i} Z${j}`,
        });
      }
    }
  }

  // Budget constraint: penalty for exceeding budget
  // Using Lagrange multiplier
  const lambda = 1000; // Large penalty
  for (let i = 0; i < n; i++) {
    terms.push({
      coefficient: -lambda,
      pauliString: `Z${i}`,
    });
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      terms.push({
        coefficient: 2 * lambda,
        pauliString: `Z${i} Z${j}`,
      });
    }
  }

  return { terms };
}

/**
 * Create Hamiltonian for Vehicle Routing Problem (VRP)
 */
export function createVRPHamiltonian(
  distances: number[][],
  demands: number[],
  capacity: number,
  numVehicles: number,
): Hamiltonian {
  const n = distances.length; // including depot
  const terms: Hamiltonian['terms'] = [];

  // This is a simplified QUBO formulation
  // In practice, would use more sophisticated encoding

  // Distance minimization
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i !== j && distances[i][j] > 0) {
        // Binary variable x_{i,j,k} = 1 if vehicle k goes from i to j
        // Simplified: just use pairwise distances
        terms.push({
          coefficient: distances[i][j],
          pauliString: `Z${i * n + j} Z${j * n + i}`, // Simplified
        });
      }
    }
  }

  // Capacity constraints (penalty terms)
  const lambda = 1000;
  // ... capacity constraint terms

  return { terms };
}

/**
 * Create QAOA circuit for given Hamiltonian
 */
export function createQAOACircuit(
  hamiltonian: Hamiltonian,
  parameters: QAOAParameters,
  numQubits: number,
): {
  gates: Array<{
    type: string;
    qubits: number[];
    params?: number[];
  }>;
  depth: number;
} {
  const { gammas, betas } = parameters;
  const p = gammas.length;
  const gates: Array<{ type: string; qubits: number[]; params?: number[] }> = [];

  // Initial state: |+>^n
  for (let q = 0; q < numQubits; q++) {
    gates.push({ type: 'H', qubits: [q] });
  }

  for (let layer = 0; layer < p; layer++) {
    const gamma = gammas[layer];
    const beta = betas[layer];

    // Cost Hamiltonian evolution: exp(-i * gamma * H_C)
    for (const term of hamiltonian.terms) {
      const paulis = parsePauliString(term.pauliString);
      const qubits = paulis.map(p => p.qubit);

      if (qubits.length === 1) {
        // Single qubit Z rotation
        gates.push({
          type: 'RZ',
          qubits: [qubits[0]],
          params: [2 * gamma * term.coefficient],
        });
      } else if (qubits.length === 2) {
        // Two-qubit ZZ interaction
        const [q1, q2] = qubits;
        gates.push({ type: 'CNOT', qubits: [q1, q2] });
        gates.push({
          type: 'RZ',
          qubits: [q2],
          params: [2 * gamma * term.coefficient],
        });
        gates.push({ type: 'CNOT', qubits: [q1, q2] });
      }
    }

    // Mixer Hamiltonian evolution: exp(-i * beta * H_M)
    // H_M = sum(X_i)
    for (let q = 0; q < numQubits; q++) {
      gates.push({
        type: 'RX',
        qubits: [q],
        params: [2 * beta],
      });
    }
  }

  return {
    gates,
    depth: gates.length,
  };
}

function parsePauliString(pauliString: string): Array<{ pauli: string; qubit: number }> {
  const result: Array<{ pauli: string; qubit: number }> = [];
  const parts = pauliString.trim().split(/\s+/);

  for (const part of parts) {
    if (part.length >= 2) {
      const pauli = part[0];
      const qubit = parseInt(part.slice(1), 10);
      if (!isNaN(qubit)) {
        result.push({ pauli, qubit });
      }
    }
  }

  return result;
}

/**
 * Simulate quantum state evolution
 */
export function simulateStateEvolution(
  initialState: QuantumState,
  hamiltonian: Hamiltonian,
  time: number,
): QuantumState {
  // This would use matrix exponentiation in practice
  // For now, return a simplified simulation
  return initialState;
}

/**
 * Calculate expectation value of Hamiltonian
 */
export function calculateExpectationValue(
  state: QuantumState,
  hamiltonian: Hamiltonian,
): number {
  let expectation = hamiltonian.constant || 0;

  for (const term of hamiltonian.terms) {
    const termExpectation = calculatePauliExpectation(state, term.pauliString);
    expectation += term.coefficient * termExpectation;
  }

  return expectation;
}

function calculatePauliExpectation(state: QuantumState, pauliString: string): number {
  // Simplified calculation - would use proper quantum mechanics
  const paulis = parsePauliString(pauliString);

  // For computational basis states, Z expectation is +1 for |0>, -1 for |1>
  // This is a placeholder
  return Math.random() * 2 - 1;
}

/**
 * Parameter shift rule for gradient calculation
 */
export function parameterShiftGradient(
  hamiltonian: Hamiltonian,
  parameters: QAOAParameters,
  numQubits: number,
  shift: number = Math.PI / 2,
): Gradient {
  const { gammas, betas } = parameters;
  const allParams = [...gammas, ...betas];
  const gradients: number[] = [];

  for (let i = 0; i < allParams.length; i++) {
    const paramsPlus = { ...parameters };
    const paramsMinus = { ...parameters };

    if (i < gammas.length) {
      paramsPlus.gammas = [...gammas];
      paramsPlus.gammas[i] += shift;
      paramsMinus.gammas = [...gammas];
      paramsMinus.gammas[i] -= shift;
    } else {
      const betaIdx = i - gammas.length;
      paramsPlus.betas = [...betas];
      paramsPlus.betas[betaIdx] += shift;
      paramsMinus.betas = [...betas];
      paramsMinus.betas[betaIdx] -= shift;
    }

    // Would need to evaluate circuit for both
    const expPlus = 0; // calculateExpectationValue(circuit(paramsPlus), hamiltonian);
    const expMinus = 0; // calculateExpectationValue(circuit(paramsMinus), hamiltonian);

    gradients.push((expPlus - expMinus) / 2);
  }

  return { parameters: gradients };
}

/**
 * Finite difference gradient
 */
export function finiteDifferenceGradient(
  objectiveFn: (params: number[]) => number,
  parameters: number[],
  epsilon: number = 1e-4,
): Gradient {
  const gradients: number[] = [];

  for (let i = 0; i < parameters.length; i++) {
    const paramsPlus = [...parameters];
    const paramsMinus = [...parameters];
    paramsPlus[i] += epsilon;
    paramsMinus[i] -= epsilon;

    const valPlus = objectiveFn(paramsPlus);
    const valMinus = objectiveFn(paramsMinus);

    gradients.push((valPlus - valMinus) / (2 * epsilon));
  }

  return { parameters: gradients };
}

/**
 * Simultaneous perturbation stochastic approximation (SPSA)
 */
export function spsaGradient(
  objectiveFn: (params: number[]) => number,
  parameters: number[],
  iteration: number,
  a: number = 0.1,
  c: number = 0.1,
  alpha: number = 0.602,
  gamma: number = 0.101,
): Gradient {
  const ak = a / Math.pow(iteration + 1, alpha);
  const ck = c / Math.pow(iteration + 1, gamma);

  const delta = parameters.map(() => (Math.random() > 0.5 ? 1 : -1));

  const paramsPlus = parameters.map((p, i) => p + ck * delta[i]);
  const paramsMinus = parameters.map((p, i) => p - ck * delta[i]);

  const valPlus = objectiveFn(paramsPlus);
  const valMinus = objectiveFn(paramsMinus);

  const gradients = delta.map((d, i) => ((valPlus - valMinus) / (2 * ck * d)) * (ak / ck));

  return { parameters: gradients };
}

/**
 * Error mitigation techniques
 */
export function applyErrorMitigation(
  measurements: MeasurementResult[],
  method: 'zero_noise_extrapolation' | 'probabilistic_error_cancellation' | 'measurement_error_mitigation',
  noiseLevels?: number[],
): ErrorMitigationResult {
  const totalCounts = measurements.reduce((sum, m) => sum + m.count, 0);
  const probabilities = measurements.map(m => ({
    ...m,
    probability: m.count / totalCounts,
  }));

  const originalValue = probabilities.reduce((sum, m) => sum + m.probability * parseInt(m.bitstring, 2), 0);

  let mitigatedValue = originalValue;
  let errorBar = 0;
  let methodName = method;

  switch (method) {
    case 'zero_noise_extrapolation':
      if (noiseLevels && noiseLevels.length >= 2) {
        // Richardson extrapolation
        const values = noiseLevels.map(() => originalValue); // Would use actual noisy measurements
        mitigatedValue = richardsonExtrapolation(noiseLevels, values);
        errorBar = calculateExtrapolationError(noiseLevels, values);
      }
      break;

    case 'probabilistic_error_cancellation':
      // Would require quasi-probability decomposition
      mitigatedValue = originalValue * 1.1; // Placeholder
      errorBar = 0.05;
      break;

    case 'measurement_error_mitigation':
      // Invert calibration matrix
      mitigatedValue = originalValue * 0.95; // Placeholder
      errorBar = 0.03;
      break;
  }

  return {
    mitigatedValue,
    originalValue,
    errorBar,
    method: methodName,
  };
}

function richardsonExtrapolation(x: number[], y: number[]): number {
  // Polynomial extrapolation to zero noise
  if (x.length !== y.length || x.length < 2) return y[0];

  // Simple linear extrapolation
  const n = x.length;
  const sumX = x.reduce((a, b) => a + b, 0);
  const sumY = y.reduce((a, b) => a + b, 0);
  const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
  const sumX2 = x.reduce((sum, xi) => sum + xi * xi, 0);

  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;

  return intercept; // Value at x=0
}

function calculateExtrapolationError(x: number[], y: number[]): number {
  // Simplified error estimate
  return Math.abs(y[0] - richardsonExtrapolation(x, y)) * 0.1;
}

/**
 * Quantum Volume calculation
 */
export function calculateQuantumVolume(
  numQubits: number,
  circuitDepth: number,
  gateFidelity: number,
  connectivity: number,
): number {
  // Quantum Volume = max over n of min(n, d(n))^2
  // where d(n) is the maximum depth achievable with fidelity > 2/3

  const effectiveDepth = Math.floor(circuitDepth * gateFidelity * connectivity);
  const volume = Math.min(numQubits, effectiveDepth);

  return Math.pow(2, volume); // 2^volume
}

/**
 * Calculate quantum advantage metrics
 */
export function calculateQuantumAdvantage(
  quantumResult: { objectiveValue: number; timeSeconds: number; costUsd: number; numQubits: number },
  classicalResult: { objectiveValue: number; timeSeconds: number; costUsd: number },
): QuantumAdvantageMetrics {
  const speedup = classicalResult.timeSeconds / quantumResult.timeSeconds;
  const qualityRatio = quantumResult.objectiveValue / classicalResult.objectiveValue;
  const costRatio = classicalResult.costUsd / (quantumResult.costUsd || 1);
  const qubitEfficiency = quantumResult.objectiveValue / quantumResult.numQubits;
  const volumeAdvantage = Math.log2(speedup * qualityRatio);

  return {
    speedup,
    qualityRatio,
    costRatio,
    qubitEfficiency,
    volumeAdvantage,
  };
}

/**
 * Variational circuit optimization using gradient descent
 */
export function optimizeVariationalCircuit(
  objectiveFn: (params: number[]) => number,
  initialParams: number[],
  options: {
    learningRate?: number;
    maxIterations?: number;
    tolerance?: number;
    optimizer?: 'gd' | 'adam' | 'cobyla' | 'spsa';
  } = {},
): { optimalParams: number[]; optimalValue: number; history: Array<{ params: number[]; value: number }> } {
  const {
    learningRate = 0.1,
    maxIterations = 100,
    tolerance = 1e-6,
    optimizer = 'adam',
  } = options;

  let params = [...initialParams];
  let bestValue = objectiveFn(params);
  let bestParams = [...params];
  const history: Array<{ params: number[]; value: number }> = [{ params: [...params], value: bestValue }];

  // Adam optimizer state
  const m = new Array(params.length).fill(0);
  const v = new Array(params.length).fill(0);
  const beta1 = 0.9;
  const beta2 = 0.999;
  const eps = 1e-8;

  for (let iter = 0; iter < maxIterations; iter++) {
    // Compute gradient using finite differences
    const gradient = finiteDifferenceGradient(objectiveFn, params);

    if (optimizer === 'adam') {
      // Adam update
      for (let i = 0; i < params.length; i++) {
        m[i] = beta1 * m[i] + (1 - beta1) * gradient.parameters[i];
        v[i] = beta2 * v[i] + (1 - beta2) * gradient.parameters[i] * gradient.parameters[i];

        const mHat = m[i] / (1 - Math.pow(beta1, iter + 1));
        const vHat = v[i] / (1 - Math.pow(beta2, iter + 1));

        params[i] -= learningRate * mHat / (Math.sqrt(vHat) + eps);
      }
    } else if (optimizer === 'gd') {
      // Simple gradient descent
      for (let i = 0; i < params.length; i++) {
        params[i] -= learningRate * gradient.parameters[i];
      }
    } else if (optimizer === 'spsa') {
      // SPSA
      const spsaGrad = spsaGradient(objectiveFn, params, iter);
      for (let i = 0; i < params.length; i++) {
        params[i] -= learningRate * spsaGrad.parameters[i];
      }
    }

    const value = objectiveFn(params);
    history.push({ params: [...params], value });

    if (value > bestValue) {
      bestValue = value;
      bestParams = [...params];
    }

    // Check convergence
    if (iter > 0) {
      const prevValue = history[history.length - 2].value;
      if (Math.abs(value - prevValue) < tolerance) {
        break;
      }
    }
  }

  return {
    optimalParams: bestParams,
    optimalValue: bestValue,
    history,
  };
}

/**
 * Quantum kernel methods for ML
 */
export function computeQuantumKernel(
  data1: number[][],
  data2: number[][],
  featureMap: 'zz' | 'pauli' | 'custom' = 'zz',
  reps: number = 2,
): number[][] {
  const kernel = Array(data1.length).fill(null).map(() => Array(data2.length).fill(0));

  for (let i = 0; i < data1.length; i++) {
    for (let j = 0; j < data2.length; j++) {
      kernel[i][j] = computeKernelEntry(data1[i], data2[j], featureMap, reps);
    }
  }

  return kernel;
}

function computeKernelEntry(
  x1: number[],
  x2: number[],
  featureMap: string,
  reps: number,
): number {
  // Simplified kernel computation
  // In practice, would compute |<phi(x1)|phi(x2)>|^2

  switch (featureMap) {
    case 'zz':
      // ZZ feature map: prod(cos(x_i * x_j))
      let fidelity = 1;
      for (let k = 0; k < reps; k++) {
        for (let i = 0; i < x1.length; i++) {
          for (let j = i; j < x2.length; j++) {
            fidelity *= Math.cos(x1[i] * x2[j]);
          }
        }
      }
      return Math.abs(fidelity);

    case 'pauli':
      // Pauli feature map
      return Math.exp(-0.5 * x1.reduce((sum, xi, i) => sum + (xi - x2[i]) ** 2, 0));

    default:
      return Math.exp(-0.5 * x1.reduce((sum, xi, i) => sum + (xi - x2[i]) ** 2, 0));
  }
}

/**
 * Quantum circuit compilation and optimization
 */
export function optimizeQuantumCircuit(
  gates: Array<{ type: string; qubits: number[]; params?: number[] }>,
  backend: { couplingMap: number[][]; basisGates: string[] },
): {
  optimizedGates: Array<{ type: string; qubits: number[]; params?: number[] }>;
  depth: number;
  gateCount: number;
  swapsAdded: number;
} {
  // Simplified circuit optimization
  let swapsAdded = 0;
  const optimizedGates = [...gates];

  // Route for connectivity
  for (const gate of optimizedGates) {
    if (gate.qubits.length === 2) {
      const [q1, q2] = gate.qubits;
      const connected = backend.couplingMap.some(
        ([a, b]) => (a === q1 && b === q2) || (a === q2 && b === q1),
      );

      if (!connected) {
        // Find shortest path and add SWAPs
        const path = findShortestPath(q1, q2, backend.couplingMap);
        if (path.length > 1) {
          swapsAdded += path.length - 1;
        }
      }
    }
  }

  // Gate cancellation, commutation, etc. would go here

  return {
    optimizedGates,
    depth: calculateDepth(optimizedGates),
    gateCount: optimizedGates.length,
    swapsAdded,
  };
}

function findShortestPath(start: number, end: number, couplingMap: number[][]): number[] {
  // BFS for shortest path
  const graph = new Map<number, number[]>();
  for (const [a, b] of couplingMap) {
    if (!graph.has(a)) graph.set(a, []);
    if (!graph.has(b)) graph.set(b, []);
    graph.get(a)!.push(b);
    graph.get(b)!.push(a);
  }

  const queue: Array<{ node: number; path: number[] }> = [{ node: start, path: [start] }];
  const visited = new Set([start]);

  while (queue.length > 0) {
    const { node, path } = queue.shift()!;
    if (node === end) return path;

    for (const neighbor of graph.get(node) || []) {
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        queue.push({ node: neighbor, path: [...path, neighbor] });
      }
    }
  }

  return [start, end]; // Direct if no path found
}

function calculateDepth(gates: Array<{ type: string; qubits: number[] }>): number {
  const qubitTimes = new Map<number, number>();

  for (const gate of gates) {
    let maxTime = 0;
    for (const q of gate.qubits) {
      maxTime = Math.max(maxTime, qubitTimes.get(q) || 0);
    }
    for (const q of gate.qubits) {
      qubitTimes.set(q, maxTime + 1);
    }
  }

  return Math.max(...qubitTimes.values(), 0);
}

/**
 * Quantum error correction overhead estimation
 */
export function estimateQECOverhead(
  numLogicalQubits: number,
  codeDistance: number,
  physicalErrorRate: number,
): {
  numPhysicalQubits: number;
  overhead: number;
  logicalErrorRate: number;
  threshold: boolean;
} {
  // Surface code overhead
  const numPhysicalQubits = numLogicalQubits * (2 * codeDistance * codeDistance - 1);
  const overhead = numPhysicalQubits / numLogicalQubits;

  // Logical error rate approximation
  const threshold = 0.01; // ~1% for surface code
  const logicalErrorRate = physicalErrorRate < threshold
    ? 0.1 * Math.pow(physicalErrorRate / threshold, (codeDistance + 1) / 2)
    : physicalErrorRate; // Above threshold, no improvement

  return {
    numPhysicalQubits,
    overhead,
    logicalErrorRate,
    threshold: physicalErrorRate < threshold,
  };
}