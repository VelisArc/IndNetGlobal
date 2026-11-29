import {
  commercialComponent,
  compositeScore,
  concentrationComponent,
  deliveryComponent,
  disputeComponent,
  normaliseWeights,
  qualityComponent,
  responsivenessComponent,
  riskBand,
  verificationComponent,
} from './risk-math.util';
import { DEFAULT_RISK_WEIGHTS } from './entities/supplier-risk-config.entity';

describe('risk math', () => {
  describe('deliveryComponent', () => {
    it('scores on-time share and stays neutral without evidence', () => {
      expect(deliveryComponent(1)).toBe(100);
      expect(deliveryComponent(0.5)).toBe(50);
      expect(deliveryComponent(null)).toBe(50);
    });
  });

  describe('qualityComponent', () => {
    it('penalises critical NCRs more than broad minor findings', () => {
      const clean = qualityComponent({ criticalNcrRate: 0, anyNcrRate: 0 });
      const minor = qualityComponent({ criticalNcrRate: 0, anyNcrRate: 0.2 });
      const critical = qualityComponent({ criticalNcrRate: 0.1, anyNcrRate: 0.1 });
      expect(clean).toBe(100);
      expect(minor).toBeLessThan(clean);
      expect(critical).toBeLessThan(minor);
    });

    it('never drops below zero', () => {
      expect(
        qualityComponent({ criticalNcrRate: 1, anyNcrRate: 1 }),
      ).toBeGreaterThanOrEqual(0);
    });
  });

  describe('commercialComponent', () => {
    it('is neutral without a contract and improves with coverage', () => {
      expect(
        commercialComponent({ contractCoverage: 0, contractBreachRate: null }),
      ).toBe(50);
      expect(
        commercialComponent({ contractCoverage: 1, contractBreachRate: null }),
      ).toBe(100);
    });

    it('subtracts pricing breaches', () => {
      const clean = commercialComponent({
        contractCoverage: 1,
        contractBreachRate: null,
      });
      const breached = commercialComponent({
        contractCoverage: 1,
        contractBreachRate: 0.25,
      });
      expect(breached).toBeLessThan(clean);
    });
  });

  describe('responsivenessComponent', () => {
    it('maps participation rate to a score', () => {
      expect(responsivenessComponent(0.8)).toBe(80);
      expect(responsivenessComponent(null)).toBe(50);
    });
  });

  describe('disputeComponent', () => {
    it('degrades with dispute pressure per order', () => {
      expect(disputeComponent(0, 10)).toBe(100);
      expect(disputeComponent(1, 10)).toBe(50);
      expect(disputeComponent(2, 10)).toBe(0);
    });
  });

  describe('verificationComponent', () => {
    it('maps trust levels to thirds', () => {
      expect(verificationComponent(0)).toBe(0);
      expect(verificationComponent(3)).toBe(100);
    });
  });

  describe('concentrationComponent', () => {
    it('holds 100 below the threshold and degrades above it', () => {
      expect(concentrationComponent(0.2, 0.35)).toBe(100);
      expect(concentrationComponent(0.6, 0.35)).toBeLessThan(100);
      expect(concentrationComponent(1, 0.35)).toBe(0);
    });
  });

  describe('normaliseWeights', () => {
    it('keeps default weights unchanged', () => {
      const weights = normaliseWeights({});
      const total = Object.values(weights).reduce((sum, value) => sum + value, 0);
      expect(total).toBeCloseTo(1, 6);
    });

    it('renormalises partial edits without dropping components', () => {
      const weights = normaliseWeights({ delivery: 1 });
      const total = Object.values(weights).reduce((sum, value) => sum + value, 0);
      expect(total).toBeCloseTo(1, 6);
      expect(weights.delivery).toBeGreaterThan(DEFAULT_RISK_WEIGHTS.delivery);
      expect(weights.quality).toBeGreaterThan(0);
    });
  });

  describe('compositeScore', () => {
    it('is the weighted mean of components', () => {
      const components = {
        delivery: 100,
        quality: 100,
        commercial: 100,
        responsiveness: 100,
        dispute: 100,
        verification: 100,
        concentration: 100,
      };
      const weights = normaliseWeights({});
      expect(compositeScore(components, weights)).toBe(100);
      const failing = {
        delivery: 0,
        quality: 0,
        commercial: 0,
        responsiveness: 0,
        dispute: 0,
        verification: 0,
        concentration: 0,
      };
      expect(compositeScore(failing, weights)).toBe(0);
    });
  });

  describe('riskBand', () => {
    const thresholds = {
      low_band_min: 80,
      moderate_band_min: 60,
      elevated_band_min: 45,
      high_band_min: 30,
    };

    it('maps scores to bands at the boundaries', () => {
      expect(riskBand(90, thresholds)).toBe('low');
      expect(riskBand(80, thresholds)).toBe('low');
      expect(riskBand(70, thresholds)).toBe('moderate');
      expect(riskBand(50, thresholds)).toBe('elevated');
      expect(riskBand(35, thresholds)).toBe('high');
      expect(riskBand(10, thresholds)).toBe('critical');
    });
  });
});