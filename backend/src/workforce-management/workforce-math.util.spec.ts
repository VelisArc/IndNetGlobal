import {
  attendanceScore,
  computeLeaveDays,
  computePayroll,
  computeWorkMinutes,
  leaveAccrual,
  overtimeMinutes,
  prorateSalary,
  progressiveTax,
  round2,
} from './workforce-math.util';

describe('workforce math', () => {
  describe('computeWorkMinutes', () => {
    it('subtracts the break from the clock span', () => {
      const result = computeWorkMinutes({
        clock_in: '2026-01-01T09:00:00Z',
        clock_out: '2026-01-01T18:00:00Z',
        break_minutes: 45,
      });
      expect(result).toMatchObject({ work_minutes: 495, break_minutes: 45, valid: true });
    });

    it('caps the break at the span and rejects inverted clocks', () => {
      expect(
        computeWorkMinutes({
          clock_in: '2026-01-01T09:00:00Z',
          clock_out: '2026-01-01T09:30:00Z',
          break_minutes: 120,
        }),
      ).toMatchObject({ work_minutes: 0, break_minutes: 30 });
      expect(
        computeWorkMinutes({
          clock_in: '2026-01-01T18:00:00Z',
          clock_out: '2026-01-01T09:00:00Z',
        }).valid,
      ).toBe(false);
    });
  });

  describe('overtimeMinutes', () => {
    it('bills only time beyond the threshold in whole buckets', () => {
      const result = overtimeMinutes({ work_minutes: 555, standard_minutes: 480 });
      expect(result).toMatchObject({ overtime_minutes: 60, billable_buckets: 2 });
      expect(overtimeMinutes({ work_minutes: 500 }).overtime_minutes).toBe(0);
    });

    it('supports unbucketed overtime', () => {
      expect(overtimeMinutes({ work_minutes: 505, bucket_minutes: 0 }).overtime_minutes).toBe(25);
    });
  });

  describe('leaveAccrual', () => {
    it('caps carry-forward and nets used leave', () => {
      const result = leaveAccrual({
        joining_date: '2025-01-01',
        as_of: '2026-01-01',
        accrual_per_month: 1.5,
        max_carry_forward_days: 12,
        used_days: 4,
      });
      expect(result.elapsed_months).toBe(12);
      expect(result.accrued_days).toBe(18);
      expect(result.carry_forward_days).toBe(12);
      expect(result.available_days).toBe(8);
    });

    it('returns zero for a future joining date', () => {
      expect(leaveAccrual({ joining_date: '2030-01-01', as_of: '2026-01-01' }).available_days).toBe(0);
    });
  });

  describe('progressiveTax', () => {
    it('charges each slab only on income inside it', () => {
      expect(progressiveTax(250000)).toBe(0);
      expect(progressiveTax(500000)).toBe(12500);
      expect(progressiveTax(1000000)).toBe(62500);
    });
  });

  describe('computePayroll', () => {
    it('keeps net equal to gross less deductions', () => {
      const result = computePayroll({
        gross_monthly: 100000,
        pf_rate_pct: 12,
        annual_taxable: 600000,
        professional_tax: 200,
        lwf: 50,
        other_deductions: 1000,
      });
      expect(result.gross).toBe(100000);
      expect(result.total_deductions).toBe(round2(100000 - result.net));
      expect(result.deductions.map((deduction) => deduction.code)).toContain('PF');
      expect(result.deductions.map((deduction) => deduction.code)).toContain('TAX');
    });

    it('supports a flat tax regime', () => {
      const flat = computePayroll({
        gross_monthly: 50000,
        use_progressive_tax: false,
        tax_rate_pct: 10,
      });
      expect(flat.tax).toBe(5000);
    });
  });

  describe('prorateSalary', () => {
    it('pays only present and paid-leave days', () => {
      const result = prorateSalary({
        base_salary: 60000,
        working_days: 30,
        present_days: 20,
        paid_leave_days: 4,
      });
      expect(result).toMatchObject({ per_day: 2000, paid_days: 24, unpaid_days: 6, gross: 48000 });
    });
  });

  describe('attendanceScore', () => {
    it('grades high attendance with overtime as excellent', () => {
      const result = attendanceScore({
        present_days: 22,
        working_days: 22,
        overtime_minutes: 600,
      });
      expect(result.band).toBe('excellent');
      expect(result.score).toBeLessThanOrEqual(100);
    });

    it('grades poor attendance', () => {
      expect(attendanceScore({ present_days: 10, working_days: 25 }).band).toBe('poor');
    });
  });

  describe('computeLeaveDays', () => {
    it('excludes weekends and holidays and applies half days', () => {
      const result = computeLeaveDays({
        start_date: '2026-01-05',
        end_date: '2026-01-09',
        holidays: ['2026-01-07'],
        half_days: 0.5,
      });
      expect(result.calendar_days).toBe(5);
      expect(result.excluded_days).toBe(1);
      expect(result.chargeable_days).toBe(3.5);
    });
  });
});
