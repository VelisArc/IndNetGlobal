import { BadRequestException } from '@nestjs/common';
import {
  nextRecurringDate,
  recurringDateOnly,
} from './recurring-invoice.util';

describe('recurring invoice dates', () => {
  it('preserves month-end and configured calendar anchors', () => {
    expect(nextRecurringDate('2026-02-28', 'monthly', '2026-01-31')).toBe(
      '2026-03-31',
    );
    expect(nextRecurringDate('2026-01-31', 'quarterly', '2026-01-31', 31)).toBe(
      '2026-04-30',
    );
    expect(nextRecurringDate('2026-04-30', 'quarterly', '2026-01-31', 31)).toBe(
      '2026-07-31',
    );
  });

  it('advances weekly schedules and clamps leap-day annual schedules', () => {
    expect(nextRecurringDate('2026-01-31', 'weekly', '2026-01-31')).toBe(
      '2026-02-07',
    );
    expect(nextRecurringDate('2025-02-28', 'yearly', '2024-02-29')).toBe(
      '2026-02-28',
    );
  });

  it('rejects malformed and impossible calendar dates', () => {
    expect(recurringDateOnly('2026-02-28', 'start_date')).toBe('2026-02-28');
    expect(() => recurringDateOnly('2026-02-29', 'start_date')).toThrow(
      BadRequestException,
    );
  });
});
