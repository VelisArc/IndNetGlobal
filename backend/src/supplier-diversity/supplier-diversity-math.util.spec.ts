import {
  ownershipScore,
  certificationScore,
  transparencyScore,
  concentrationScore,
  assessmentScore,
  bandForScore,
  normaliseCategories,
  normaliseWeights,
  spendShare,
  goalAttainment,
  goalGapAmount,
  aggregateSpend,
  spendVolatility,
  forecastAttainment,
  tenderParticipation,
  round2,
  trendSlope,
  clamp,
} from './supplier-diversity-math.util';

describe('Supplier Diversity Math Utilities', () => {
  describe('ownershipScore', () => {
    it('should return 0 for invalid percentage', () => {
      expect(ownershipScore(-10, ['minority_owned'])).toBe(0);
      expect(ownershipScore(150, ['minority_owned'])).toBe(0);
    });

    it('should return 0 for empty categories', () => {
      expect(ownershipScore(50, [])).toBe(0);
      expect(ownershipScore(50, null)).toBe(0);
    });

    it('should calculate base score from ownership percentage', () => {
      expect(ownershipScore(50, ['minority_owned'])).toBe(20); // 50% * 40 / 100 = 20
      expect(ownershipScore(100, ['minority_owned'])).toBe(40); // 100% * 40 / 100 = 40
    });

    it('should add category bonus', () => {
      // Base 20 + 3 categories * 8 = 44, capped at 60
      expect(ownershipScore(50, ['minority_owned', 'women_owned', 'veteran_owned'])).toBe(44);
    });

    it('should cap total score at 60', () => {
      expect(ownershipScore(100, ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'])).toBe(60);
    });
  });

  describe('certificationScore', () => {
    it('should return 0 for no certifications', () => {
      expect(certificationScore([], new Date())).toBe(0);
    });

    it('should score certifications expiring beyond warning period', () => {
      const futureDate = new Date();
      futureDate.setFullYear(futureDate.getFullYear() + 1);
      const certs = [{ expiry_date: futureDate.toISOString() }];

      expect(certificationScore(certs, new Date(), 90)).toBe(30);
    });

    it('should score expiring certifications lower', () => {
      const nearDate = new Date();
      nearDate.setDate(nearDate.getDate() + 30);
      const certs = [{ expiry_date: nearDate.toISOString() }];

      expect(certificationScore(certs, new Date(), 90)).toBe(15);
    });
  });

  describe('transparencyScore', () => {
    it('should score complete profiles higher', () => {
      const profile = {
        supplier_name: 'Test Supplier',
        supplier_code: 'TEST001',
        country: 'India',
        state: 'Karnataka',
        region: 'Bangalore',
        evidence_reference: 'doc-ref-001',
        notes: 'Notes here',
      };

      expect(transparencyScore(profile)).toBe(50);
    });

    it('should score partial profiles lower', () => {
      const profile = { supplier_name: 'Test Supplier' };
      expect(transparencyScore(profile)).toBe(10);
    });
  });

  describe('concentrationScore', () => {
    it('should score based on number of diverse suppliers', () => {
      expect(concentrationScore(0)).toBe(0);
      expect(concentrationScore(50)).toBe(15); // capped
      expect(concentrationScore(100)).toBe(15); // capped
    });
  });

  describe('assessmentScore', () => {
    it('should calculate weighted score correctly', () => {
      const breakdown = { ownership: 30, certification: 15, transparency: 25, concentration: 10 };
      const weights = { ownership: 40, certification: 30, transparency: 20, concentration: 10 };

      // Weighted: 30*40 + 15*30 + 25*20 + 10*10 = 1200 + 450 + 500 + 100 = 2250
      // Divided by total weight 100 = 22.5
      expect(assessmentScore(breakdown, weights)).toBe(22.5);
    });

    it('should handle zero weights', () => {
      const breakdown = { ownership: 30, certification: 15, transparency: 25, concentration: 10 };
      const weights = { ownership: 0, certification: 0, transparency: 0, concentration: 0 };

      expect(assessmentScore(breakdown, weights)).toBe(0);
    });
  });

  describe('bandForScore', () => {
    it('should return correct bands', () => {
      expect(bandForScore(90)).toBe('excellent');
      expect(bandForScore(70)).toBe('strong');
      expect(bandForScore(50)).toBe('developing');
      expect(bandForScore(30)).toBe('weak');
    });
  });

  describe('normaliseCategories', () => {
    it('should normalize categories to lowercase', () => {
      expect(normaliseCategories(['MAJORITY_OWNED', 'Women_Owned'])).toEqual(['minority_owned', 'women_owned']);
    });

    it('should remove invalid categories', () => {
      expect(normaliseCategories(['minority_owned', 'invalid_category', 'women_owned'])).toEqual([
        'minority_owned',
        'women_owned',
      ]);
    });

    it('should dedupe categories', () => {
      expect(normaliseCategories(['minority_owned', 'women_owned', 'minority_owned'])).toEqual([
        'minority_owned',
        'women_owned',
      ]);
    });
  });

  describe('normaliseWeights', () => {
    it('should normalize weights to sum to 100', () => {
      const weights = { ownership: 40, certification: 30, transparency: 20, concentration: 10 };
      const result = normaliseWeights(weights);

      const total = result.ownership + result.certification + result.transparency + result.concentration;
      expect(total).toBe(100);
    });
  });

  describe('spendShare', () => {
    it('should calculate percentage correctly', () => {
      expect(spendShare(25000, 100000)).toBe(25);
      expect(spendShare(0, 100000)).toBe(0);
    });

    it('should handle zero total spend', () => {
      expect(spendShare(100, 0)).toBe(0);
    });
  });

  describe('goalAttainment', () => {
    it('should return achieved when target met', () => {
      const result = goalAttainment(20, 25, 80);
      expect(result.status).toBe('achieved');
      expect(result.percentage).toBe(100);
    });

    it('should return at_risk when close to target', () => {
      const result = goalAttainment(20, 16, 80);
      expect(result.status).toBe('at_risk');
    });

    it('should handle edge cases', () => {
      const result = goalAttainment(20, 10, 80);
      expect(result.status).toBe('at_risk');
    });
  });

  describe('goalGapAmount', () => {
    it('should calculate gap correctly', () => {
      expect(goalGapAmount(30, 20, 100000)).toBe(10000); // 10% of 100000
    });

    it('should return 0 when actual meets target', () => {
      expect(goalGapAmount(30, 35, 100000)).toBe(0);
    });
  });

  describe('aggregateSpend', () => {
    it('should sum and calculate percentage', () => {
      const records = [
        { total_spend: 10000, diverse_spend: 3000 },
        { total_spend: 20000, diverse_spend: 8000 },
      ];

      const result = aggregateSpend(records);
      expect(result.total_spend).toBe(30000);
      expect(result.diverse_spend).toBe(11000);
      expect(result.diverse_percentage).toBeCloseTo(36.67, 1);
    });
  });

  describe('spendVolatility', () => {
    it('should calculate coefficient of variation', () => {
      const records = [
        { amount: 1000, is_diverse: true, period_key: '2024-01' },
        { amount: 2000, is_diverse: false, period_key: '2024-02' },
        { amount: 1500, is_diverse: true, period_key: '2024-03' },
      ];

      const result = spendVolatility(records);
      expect(result).toBeGreaterThan(0);
    });

    it('should return 0 for empty records', () => {
      expect(spendVolatility([])).toBe(0);
    });
  });

  describe('forecastAttainment', () => {
    it('should forecast on_track when ahead', () => {
      const result = forecastAttainment(40, 0.5, 30, 0.1);
      expect(result.risk).toBe('on_track');
      expect(result.forecasted).toBeGreaterThan(30);
    });

    it('should return insufficient_data at boundaries', () => {
      const result = forecastAttainment(50, 0, 30, 0.1);
      expect(result.risk).toBe('insufficient_data');
    });

    it('should adjust for volatility', () => {
      const resultLowVol = forecastAttainment(25, 0.5, 30, 0.05);
      const resultHighVol = forecastAttainment(25, 0.5, 30, 0.3);

      expect(resultLowVol.forecasted).toBeGreaterThan(resultHighVol.forecasted);
    });
  });

  describe('tenderParticipation', () => {
    it('should calculate participation percentage', () => {
      const result = tenderParticipation({
        invited: 100,
        diverseInvited: 25,
        awarded: 10,
        diverseAwarded: 3,
      });

      expect(result.participation_percentage).toBe(25);
      expect(result.award_percentage).toBe(30);
    });

    it('should handle zero invited suppliers', () => {
      const result = tenderParticipation({
        invited: 0,
        diverseInvited: 0,
        awarded: 0,
        diverseAwarded: 0,
      });

      expect(result.participation_percentage).toBe(0);
      expect(result.award_percentage).toBe(0);
    });
  });

  describe('round2', () => {
    it('should round to 2 decimal places', () => {
      expect(round2(123.456789)).toBe(123.46);
      expect(round2(100)).toBe(100);
    });
  });

  describe('trendSlope', () => {
    it('should calculate slope correctly', () => {
      const slope = trendSlope([1, 2, 3, 4, 5]);
      expect(slope).toBe(1); // Perfect linear trend
    });

    it('should handle flat data', () => {
      const slope = trendSlope([5, 5, 5, 5]);
      expect(slope).toBe(0);
    });
  });

  describe('clamp', () => {
    it('should clamp values to range', () => {
      expect(clamp(-10, 0, 100)).toBe(0);
      expect(clamp(50, 0, 100)).toBe(50);
      expect(clamp(150, 0, 100)).toBe(100);
    });
  });
});