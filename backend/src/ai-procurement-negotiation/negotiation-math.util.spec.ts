import {
  calculateWeightedAveragePrice,
  calculatePriceStatistics,
  analyzeConcession,
  calculateZOPA,
  calculateOpeningAnchor,
  generateConcessionPlan,
  calculateCounterOffer,
  calculatePriceElasticity,
  calculateTCO,
  calculateNegotiationPowerIndex,
  optimizeConcessionSequence,
} from './negotiation-math.util';

describe('Negotiation Math Utilities', () => {
  describe('calculateWeightedAveragePrice', () => {
    it('should calculate simple average when no weights', () => {
      const points = [
        { price: 100 },
        { price: 200 },
        { price: 300 },
      ];
      expect(calculateWeightedAveragePrice(points)).toBe(200);
    });

    it('should calculate volume-weighted average', () => {
      const points = [
        { price: 100, volume: 10 },
        { price: 200, volume: 20 },
        { price: 300, volume: 30 },
      ];
      // (100*10 + 200*20 + 300*30) / (10+20+30) = 14000/60 = 233.33
      expect(calculateWeightedAveragePrice(points)).toBeCloseTo(233.33, 1);
    });

    it('should handle empty array', () => {
      expect(calculateWeightedAveragePrice([])).toBe(0);
    });

    it('should prefer explicit weight over volume', () => {
      const points = [
        { price: 100, volume: 10, weight: 5 },
        { price: 200, volume: 20, weight: 15 },
      ];
      // (100*5 + 200*15) / 20 = 3500/20 = 175
      expect(calculateWeightedAveragePrice(points)).toBe(175);
    });
  });

  describe('calculatePriceStatistics', () => {
    it('should calculate correct statistics', () => {
      const prices = [100, 120, 110, 130, 90];
      const stats = calculatePriceStatistics(prices);
      
      expect(stats.mean).toBe(110);
      expect(stats.median).toBe(110);
      expect(stats.min).toBe(90);
      expect(stats.max).toBe(130);
      expect(stats.range).toBe(40);
      expect(stats.variance).toBeCloseTo(200, 0);
      expect(stats.stdDev).toBeCloseTo(14.14, 1);
    });

    it('should handle even number of prices for median', () => {
      const prices = [100, 200, 300, 400];
      const stats = calculatePriceStatistics(prices);
      expect(stats.median).toBe(250);
    });

    it('should handle empty array', () => {
      const stats = calculatePriceStatistics([]);
      expect(stats.mean).toBe(0);
      expect(stats.median).toBe(0);
      expect(stats.stdDev).toBe(0);
    });

    it('should handle single price', () => {
      const stats = calculatePriceStatistics([100]);
      expect(stats.mean).toBe(100);
      expect(stats.median).toBe(100);
      expect(stats.stdDev).toBe(0);
      expect(stats.coefficientOfVariation).toBe(0);
    });
  });

  describe('analyzeConcession', () => {
    it('should calculate concession correctly for price decrease', () => {
      const result = analyzeConcession(100, 90);
      expect(result.originalValue).toBe(100);
      expect(result.newValue).toBe(90);
      expect(result.absoluteChange).toBe(-10);
      expect(result.percentageChange).toBe(-10);
      expect(result.direction).toBe('decrease');
    });

    it('should calculate concession correctly for price increase', () => {
      const result = analyzeConcession(100, 110);
      expect(result.absoluteChange).toBe(10);
      expect(result.percentageChange).toBe(10);
      expect(result.direction).toBe('increase');
    });

    it('should handle zero original value', () => {
      const result = analyzeConcession(0, 100);
      expect(result.percentageChange).toBe(0);
    });
  });

  describe('calculateZOPA', () => {
    it('should find ZOPA when ranges overlap', () => {
      const zopa = calculateZOPA(80, 120, 90, 130); // Buyer 80-120, Supplier 90-130
      expect(zopa.exists).toBe(true);
      expect(zopa.overlapRange?.min).toBe(90);
      expect(zopa.overlapRange?.max).toBe(120);
      expect(zopa.overlapSize).toBe(30);
    });

    it('should return no ZOPA when ranges do not overlap', () => {
      const zopa = calculateZOPA(80, 90, 100, 120); // Buyer 80-90, Supplier 100-120
      expect(zopa.exists).toBe(false);
      expect(zopa.overlapRange).toBeUndefined();
    });

    it('should handle reversed ranges', () => {
      const zopa = calculateZOPA(120, 80, 130, 90); // Reversed
      expect(zopa.exists).toBe(true);
      expect(zopa.buyerRange.min).toBe(80);
      expect(zopa.buyerRange.max).toBe(120);
    });

    it('should handle exact boundary overlap', () => {
      const zopa = calculateZOPA(80, 100, 100, 120);
      expect(zopa.exists).toBe(true);
      expect(zopa.overlapSize).toBe(0);
    });
  });

  describe('calculateOpeningAnchor', () => {
    it('should calculate conservative anchor', () => {
      const anchor = calculateOpeningAnchor(100, 100, 'conservative');
      expect(anchor).toBe(95); // 100 * 0.95
    });

    it('should calculate moderate anchor', () => {
      const anchor = calculateOpeningAnchor(100, 100, 'moderate');
      expect(anchor).toBe(85); // 100 * 0.85
    });

    it('should calculate aggressive anchor', () => {
      const anchor = calculateOpeningAnchor(100, 100, 'aggressive');
      expect(anchor).toBe(75); // 100 * 0.75
    });

    it('should adjust for market price', () => {
      // Target well below market
      const anchor = calculateOpeningAnchor(80, 100, 'moderate');
      expect(anchor).toBeGreaterThanOrEqual(68); // Less aggressive than the plain 68 anchor
      expect(anchor).toBeLessThan(85); // Still below the target
    });

    it('should consider historical discount', () => {
      const anchor = calculateOpeningAnchor(100, 120, 'moderate', 15);
      // Expected price = 120 * 0.85 = 102, anchor should be <= 102 * 0.95 = 96.9
      expect(anchor).toBeLessThanOrEqual(97);
    });
  });

  describe('generateConcessionPlan', () => {
    it('should generate gradual concession plan', () => {
      const plan = generateConcessionPlan(100, 90, 85, 5, 'gradual');
      expect(plan.rounds.length).toBeLessThanOrEqual(5);
      expect(plan.finalPosition).toBeLessThanOrEqual(90);
      expect(plan.rounds[0].concession).toBeGreaterThan(0);
    });

    it('should generate anchored concession plan', () => {
      const plan = generateConcessionPlan(100, 90, 85, 5, 'anchored');
      expect(plan.rounds[0].concession).toBeGreaterThan(plan.rounds[1]?.concession || 0);
    });

    it('should not exceed walk-away position', () => {
      const plan = generateConcessionPlan(100, 90, 95, 5, 'gradual'); // Walk-away above target
      expect(plan.finalPosition).toBeGreaterThanOrEqual(95);
    });
  });

  describe('calculateCounterOffer', () => {
    it('should return current position when no ZOPA', () => {
      const result = calculateCounterOffer(
        100,
        { min: 90, target: 95, max: 100, current: 100 },
        { min: 110, target: 120, max: 130, current: 110 },
        1, 5
      );
      expect(result.counterOffer).toBe(100);
      expect(result.concession).toBe(0);
      expect(result.confidence).toBeLessThan(0.5);
    });

    it('should make concession when ZOPA exists', () => {
      const result = calculateCounterOffer(
        100,
        { min: 80, target: 90, max: 100, current: 100 },
        { min: 85, target: 95, max: 110, current: 85 },
        1, 5
      );
      expect(result.counterOffer).toBeLessThan(100);
      expect(result.concession).toBeGreaterThan(0);
      expect(result.confidence).toBeGreaterThan(0.5);
    });

    it('should respect position bounds', () => {
      const result = calculateCounterOffer(
        100,
        { min: 90, target: 95, max: 100, current: 100 },
        { min: 85, target: 95, max: 110, current: 85 },
        1, 5
      );
      expect(result.counterOffer).toBeGreaterThanOrEqual(90);
      expect(result.counterOffer).toBeLessThanOrEqual(100);
    });
  });

  describe('calculatePriceElasticity', () => {
    it('should predict volume decrease for price increase', () => {
      const result = calculatePriceElasticity(100, 1000, 110, -1.5);
      expect(result.predictedVolume).toBeLessThan(1000);
      expect(result.volumeChangePercentage).toBeLessThan(0);
    });

    it('should predict volume increase for price decrease', () => {
      const result = calculatePriceElasticity(100, 1000, 90, -1.5);
      expect(result.predictedVolume).toBeGreaterThan(1000);
      expect(result.volumeChangePercentage).toBeGreaterThan(0);
    });

    it('should calculate revenue impact', () => {
      const result = calculatePriceElasticity(100, 1000, 110, -1.5);
      // Volume drops 15% to 850, revenue = 110 * 850 = 93500 vs 100000
      expect(result.revenueImpact).toBeLessThan(0);
    });
  });

  describe('calculateTCO', () => {
    it('should calculate total cost of ownership', () => {
      const result = calculateTCO({
        unitPrice: 100,
        annualVolume: 1000,
        freightCostPerUnit: 5,
        dutyRate: 5,
        carryingCostRate: 0.15,
        averageInventoryDays: 30,
      });
      
      expect(result.totalAnnualCost).toBeGreaterThan(100000); // Base material cost
      expect(result.unitTCO).toBeGreaterThan(100);
      expect(result.costBreakdown.materialCost).toBe(100000);
      expect(result.costBreakdown.freightCost).toBe(5000);
    });

    it('should include cash flow benefit from payment terms', () => {
      const result = calculateTCO({
        unitPrice: 100,
        annualVolume: 1000,
        paymentTermsDays: 60,
        costOfCapital: 0.10,
      });
      expect(result.costBreakdown.cashFlowBenefit).toBeGreaterThan(0);
      expect(result.totalAnnualCost).toBeLessThan(100000 + 100000 * 0.10 * 60 / 365);
    });
  });

  describe('calculateNegotiationPowerIndex', () => {
    it('should rate very strong for dominant buyer', () => {
      const result = calculateNegotiationPowerIndex({
        buyerSpendShare: 0.9,
        supplierDependency: 0.1,
        alternativeSuppliers: 9,
        switchingCost: 0.1,
        marketConcentration: 0.1,
        informationAsymmetry: 0.1,
        relationshipStrength: 0.7,
        timePressure: 0.1,
      });
      expect(result.interpretation).toBe('very_strong');
      expect(result.score).toBeGreaterThan(0.75);
    });

    it('should rate strong for a clear but not total advantage', () => {
      const result = calculateNegotiationPowerIndex({
        buyerSpendShare: 0.8,
        supplierDependency: 0.2,
        alternativeSuppliers: 5,
        switchingCost: 0.1,
        marketConcentration: 0.2,
        informationAsymmetry: 0.1,
        relationshipStrength: 0.7,
        timePressure: 0.1,
      });
      expect(result.interpretation).toBe('strong');
      expect(result.score).toBeGreaterThan(0.6);
    });

    it('should rate very weak for weak buyer', () => {
      const result = calculateNegotiationPowerIndex({
        buyerSpendShare: 0.1,
        supplierDependency: 0.8,
        alternativeSuppliers: 0,
        switchingCost: 0.9,
        marketConcentration: 0.8,
        informationAsymmetry: 0.8,
        relationshipStrength: 0.2,
        timePressure: 0.8,
      });
      expect(result.interpretation).toBe('very_weak');
      expect(result.score).toBeLessThan(0.3);
    });

    it('should rate balanced for equal power', () => {
      const result = calculateNegotiationPowerIndex({
        buyerSpendShare: 0.5,
        supplierDependency: 0.5,
        alternativeSuppliers: 3,
        switchingCost: 0.5,
        marketConcentration: 0.5,
        informationAsymmetry: 0.5,
        relationshipStrength: 0.5,
        timePressure: 0.5,
      });
      expect(result.interpretation).toBe('balanced');
    });
  });

  describe('optimizeConcessionSequence', () => {
    it('should prioritize high trade efficiency issues', () => {
      const issues = [
        { id: '1', name: 'Price', valueToBuyer: 50, valueToSupplier: 80, buyerPriority: 10, supplierPriority: 8, concessionCost: 30 },
        { id: '2', name: 'Payment', valueToBuyer: 20, valueToSupplier: 60, buyerPriority: 5, supplierPriority: 9, concessionCost: 10 },
        { id: '3', name: 'Delivery', valueToBuyer: 30, valueToSupplier: 20, buyerPriority: 8, supplierPriority: 4, concessionCost: 15 },
      ];
      
      const sequence = optimizeConcessionSequence(issues, 40);
      
      // Payment has highest trade efficiency (60/10 = 6), should be first
      expect(sequence[0].issueId).toBe('2');
      expect(sequence[0].tradeValue).toBeGreaterThan(0);
    });

    it('should respect max total concession', () => {
      const issues = [
        { id: '1', name: 'A', valueToBuyer: 50, valueToSupplier: 80, buyerPriority: 10, supplierPriority: 8, concessionCost: 30 },
        { id: '2', name: 'B', valueToBuyer: 20, valueToSupplier: 60, buyerPriority: 5, supplierPriority: 9, concessionCost: 20 },
      ];
      
      const sequence = optimizeConcessionSequence(issues, 30);
      const totalConcession = sequence.reduce((sum, s) => sum + s.recommendedConcession, 0);
      expect(totalConcession).toBeLessThanOrEqual(30);
    });
  });
});