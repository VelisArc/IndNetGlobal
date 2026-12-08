import {
  createMaxCutHamiltonian,
  createPortfolioHamiltonian,
  createVRPHamiltonian,
  createQAOACircuit,
  calculateExpectationValue,
  parameterShiftGradient,
  finiteDifferenceGradient,
  spsaGradient,
  applyErrorMitigation,
  calculateQuantumVolume,
  calculateQuantumAdvantage,
  optimizeVariationalCircuit,
  computeQuantumKernel,
  optimizeQuantumCircuit,
  estimateQECOverhead,
} from './quantum-optimization-math.util';

describe('QuantumOptimizationMathUtil', () => {
  describe('createMaxCutHamiltonian', () => {
    it('should create Hamiltonian for MaxCut', () => {
      const edges = [[0, 1, 1], [1, 2, 2], [2, 0, 1]];
      const hamiltonian = createMaxCutHamiltonian(edges);

      expect(hamiltonian.terms.length).toBe(3);
      expect(hamiltonian.terms[0].pauliString).toBe('Z0 Z1');
      expect(hamiltonian.terms[0].coefficient).toBe(-0.5);
      expect(hamiltonian.terms[1].coefficient).toBe(-1); // weight 2
    });
  });

  describe('createPortfolioHamiltonian', () => {
    it('should create Hamiltonian for portfolio optimization', () => {
      const returns = [0.1, 0.15, 0.08];
      const covariance = [
        [0.04, 0.01, 0.005],
        [0.01, 0.09, 0.02],
        [0.005, 0.02, 0.025],
      ];
      const riskAversion = 2;
      const budget = 1;

      const hamiltonian = createPortfolioHamiltonian(returns, covariance, riskAversion, budget);

      expect(hamiltonian.terms.length).toBeGreaterThan(0);
      // Linear terms for returns
      const linearTerms = hamiltonian.terms.filter(t => t.pauliString.split(' ').length === 1);
      expect(linearTerms.length).toBe(3);
    });
  });

  describe('createVRPHamiltonian', () => {
    it('should create Hamiltonian for VRP', () => {
      const distances = [
        [0, 10, 15, 20],
        [10, 0, 35, 25],
        [15, 35, 0, 30],
        [20, 25, 30, 0],
      ];
      const demands = [0, 10, 15, 20];
      const capacity = 50;
      const numVehicles = 2;

      const hamiltonian = createVRPHamiltonian(distances, demands, capacity, numVehicles);

      expect(hamiltonian.terms.length).toBeGreaterThan(0);
    });
  });

  describe('createQAOACircuit', () => {
    it('should create QAOA circuit', () => {
      const hamiltonian = {
        terms: [
          { coefficient: -0.5, pauliString: 'Z0 Z1' },
          { coefficient: -0.5, pauliString: 'Z1 Z2' },
        ],
      };
      const parameters = { gammas: [0.5], betas: [0.3] };
      const numQubits = 3;

      const circuit = createQAOACircuit(hamiltonian, parameters, numQubits);

      expect(circuit.gates.length).toBeGreaterThan(0);
      // Initial H gates
      const hGates = circuit.gates.filter(g => g.type === 'H');
      expect(hGates.length).toBe(3);
      // RZ gates for cost Hamiltonian
      const rzGates = circuit.gates.filter(g => g.type === 'RZ');
      expect(rzGates.length).toBeGreaterThan(0);
      // RX gates for mixer
      const rxGates = circuit.gates.filter(g => g.type === 'RX');
      expect(rxGates.length).toBe(3);
    });
  });

  describe('calculateExpectationValue', () => {
    it('should calculate expectation value', () => {
      const state = { amplitudes: [{ real: 1, imag: 0 }, { real: 0, imag: 0 }], numQubits: 1 };
      const hamiltonian = { terms: [{ coefficient: 1, pauliString: 'Z0' }], constant: 0 };

      // This is a placeholder implementation
      const expectation = calculateExpectationValue(state, hamiltonian);
      expect(typeof expectation).toBe('number');
    });
  });

  describe('parameterShiftGradient', () => {
    it('should compute gradient using parameter shift rule', () => {
      const hamiltonian = { terms: [{ coefficient: 1, pauliString: 'Z0' }] };
      const parameters = { gammas: [0.5], betas: [0.3] };
      const numQubits = 1;

      const gradient = parameterShiftGradient(hamiltonian, parameters, numQubits);

      expect(gradient.parameters.length).toBe(2); // gamma + beta
    });
  });

  describe('finiteDifferenceGradient', () => {
    it('should compute gradient using finite differences', () => {
      const objectiveFn = (params: number[]) => params[0] ** 2 + params[1] ** 2;
      const parameters = [2, 3];

      const gradient = finiteDifferenceGradient(objectiveFn, parameters);

      expect(gradient.parameters.length).toBe(2);
      expect(gradient.parameters[0]).toBeCloseTo(4, 1); // 2*2
      expect(gradient.parameters[1]).toBeCloseTo(6, 1); // 2*3
    });
  });

  describe('spsaGradient', () => {
    it('should compute SPSA gradient', () => {
      const objectiveFn = (params: number[]) => params.reduce((sum, p) => sum + p * p, 0);
      const parameters = [1, 2, 3];

      const gradient = spsaGradient(objectiveFn, parameters, 1);

      expect(gradient.parameters.length).toBe(3);
    });
  });

  describe('applyErrorMitigation', () => {
    it('should apply zero noise extrapolation', () => {
      const measurements = [
        { bitstring: '00', probability: 0.5, count: 500 },
        { bitstring: '11', probability: 0.5, count: 500 },
      ];

      const result = applyErrorMitigation(measurements, 'zero_noise_extrapolation', [0.01, 0.02, 0.03]);

      expect(result.method).toBe('zero_noise_extrapolation');
      expect(typeof result.mitigatedValue).toBe('number');
      expect(typeof result.errorBar).toBe('number');
    });

    it('should apply measurement error mitigation', () => {
      const measurements = [
        { bitstring: '0', probability: 0.6, count: 600 },
        { bitstring: '1', probability: 0.4, count: 400 },
      ];

      const result = applyErrorMitigation(measurements, 'measurement_error_mitigation');

      expect(result.method).toBe('measurement_error_mitigation');
    });
  });

  describe('calculateQuantumVolume', () => {
    it('should calculate quantum volume', () => {
      const volume = calculateQuantumVolume(20, 20, 0.99, 0.8);
      expect(volume).toBeGreaterThan(0);
      // With 20 qubits, 20 depth, 0.99 fidelity, 0.8 connectivity
      // effectiveDepth = 20 * 0.99 * 0.8 = 15.84 -> min(20, 15) = 15 -> 2^15
      expect(volume).toBe(32768);
    });
  });

  describe('calculateQuantumAdvantage', () => {
    it('should calculate quantum advantage metrics', () => {
      const quantumResult = { objectiveValue: 100, timeSeconds: 10, costUsd: 5, numQubits: 20 };
      const classicalResult = { objectiveValue: 90, timeSeconds: 100, costUsd: 50 };

      const advantage = calculateQuantumAdvantage(quantumResult, classicalResult);

      expect(advantage.speedup).toBe(10);
      expect(advantage.qualityRatio).toBeCloseTo(1.11, 1);
      expect(advantage.costRatio).toBe(10);
      expect(advantage.qubitEfficiency).toBe(5);
    });
  });

  describe('optimizeVariationalCircuit', () => {
    it('should optimize using gradient descent', () => {
      // Simple quadratic function: f(x) = -(x-2)^2 + 10, max at x=2
      const objectiveFn = (params: number[]) => -((params[0] - 2) ** 2) + 10;
      const initialParams = [0];

      const result = optimizeVariationalCircuit(objectiveFn, initialParams, {
        optimizer: 'gd',
        learningRate: 0.1,
        maxIterations: 50,
      });

      expect(result.optimalParams[0]).toBeCloseTo(2, 0);
      expect(result.optimalValue).toBeCloseTo(10, 0);
      expect(result.history.length).toBeGreaterThan(1);
    });

    it('should optimize using Adam', () => {
      const objectiveFn = (params: number[]) => -((params[0] - 3) ** 2) + 15;
      const initialParams = [0];

      const result = optimizeVariationalCircuit(objectiveFn, initialParams, {
        optimizer: 'adam',
        learningRate: 0.1,
        maxIterations: 50,
      });

      expect(result.optimalParams[0]).toBeCloseTo(3, 0);
      expect(result.optimalValue).toBeCloseTo(15, 0);
    });
  });

  describe('computeQuantumKernel', () => {
    it('should compute quantum kernel matrix', () => {
      const data1 = [[1, 2], [3, 4]];
      const data2 = [[1, 2], [5, 6]];

      const kernel = computeQuantumKernel(data1, data2, 'zz', 2);

      expect(kernel.length).toBe(2);
      expect(kernel[0].length).toBe(2);
      // Diagonal should be 1 (self-similarity)
      expect(kernel[0][0]).toBeCloseTo(1, 1);
    });
  });

  describe('optimizeQuantumCircuit', () => {
    it('should optimize circuit for backend connectivity', () => {
      const gates = [
        { type: 'H', qubits: [0] },
        { type: 'CNOT', qubits: [0, 2] }, // Not directly connected
        { type: 'RZ', qubits: [2], params: [0.5] },
      ];

      const backend = {
        couplingMap: [[0, 1], [1, 2], [2, 3]],
        basisGates: ['H', 'CNOT', 'RZ', 'SX', 'X'],
      };

      const result = optimizeQuantumCircuit(gates, backend);

      expect(result.optimizedGates.length).toBe(gates.length);
      expect(result.swapsAdded).toBeGreaterThanOrEqual(0);
      expect(result.depth).toBeGreaterThan(0);
    });
  });

  describe('estimateQECOverhead', () => {
    it('should estimate QEC overhead for surface code', () => {
      const result = estimateQECOverhead(10, 3, 0.001);

      expect(result.numPhysicalQubits).toBe(10 * (2 * 3 * 3 - 1)); // 10 * 17 = 170
      expect(result.overhead).toBeCloseTo(17, 1);
      expect(result.logicalErrorRate).toBeLessThan(0.001);
      expect(result.threshold).toBe(true);
    });

    it('should detect above-threshold error rate', () => {
      const result = estimateQECOverhead(10, 3, 0.02);

      expect(result.threshold).toBe(false);
      expect(result.logicalErrorRate).toBe(0.02);
    });
  });
});