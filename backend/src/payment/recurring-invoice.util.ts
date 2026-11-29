import { BadRequestException } from '@nestjs/common';
import { requireDate } from '../utils/validation.util';

export type RecurringFrequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export function recurringDateOnly(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestException(`${field} must use YYYY-MM-DD format`);
  }
  const parsed = requireDate(value, field);
  const normalized = parsed.toISOString().slice(0, 10);
  if (normalized !== value) {
    throw new BadRequestException(`${field} must be a real calendar date`);
  }
  return normalized;
}

export function nextRecurringDate(
  currentPeriod: string,
  frequency: RecurringFrequency,
  anchorDate: string,
  configuredDay?: number | null,
): string {
  if (!['weekly', 'monthly', 'quarterly', 'yearly'].includes(frequency)) {
    throw new BadRequestException('Unsupported recurring invoice frequency');
  }
  const current = new Date(`${currentPeriod}T00:00:00.000Z`);
  const anchor = new Date(`${anchorDate}T00:00:00.000Z`);
  if (frequency === 'weekly') {
    current.setUTCDate(current.getUTCDate() + 7);
    return current.toISOString().slice(0, 10);
  }

  let year = current.getUTCFullYear();
  let month = current.getUTCMonth();
  if (frequency === 'yearly') {
    year += 1;
    month = anchor.getUTCMonth();
  } else {
    month += frequency === 'quarterly' ? 3 : 1;
    year += Math.floor(month / 12);
    month %= 12;
  }

  const day = configuredDay || anchor.getUTCDate();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, lastDay)))
    .toISOString()
    .slice(0, 10);
}
