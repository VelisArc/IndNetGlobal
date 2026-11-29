import {
  TICKET_TRANSITIONS,
} from './entities/warranty.entity';
import {
  computeWarrantyEnd,
  nextRegistrationNumber,
  nextTicketNumber,
  shouldEscalate,
  slaDue,
  ticketSlaState,
  validTransition,
} from './warranty.util';

describe('warranty SLA and coverage math', () => {
  it('computes coverage ending the day before the anniversary', () => {
    expect(computeWarrantyEnd(new Date('2026-01-15T00:00:00Z'), 12)).toEqual(
      new Date('2027-01-14T00:00:00Z'),
    );
    expect(computeWarrantyEnd(new Date('2026-03-31T00:00:00Z'), 1)).toEqual(
      new Date('2026-04-29T00:00:00Z'),
    );
    expect(computeWarrantyEnd(new Date('2024-02-29T00:00:00Z'), 12)).toEqual(
      new Date('2025-02-27T00:00:00Z'),
    );
  });

  it('classifies ticket SLA states, including breach and met', () => {
    const now = new Date('2026-11-30T12:00:00Z');
    const base = {
      status: 'in_progress' as const,
      response_due_at: new Date('2026-11-30T16:00:00Z'),
      resolution_due_at: new Date('2026-12-02T12:00:00Z'),
      first_response_at: null,
      resolved_at: null,
    };
    expect(ticketSlaState(base, now)).toEqual({
      response: 'due_soon',
      resolution: 'on_track',
    });
    expect(
      ticketSlaState(
        {
          ...base,
          first_response_at: new Date('2026-11-30T13:00:00Z'),
          resolution_due_at: new Date('2026-11-30T13:00:00Z'),
          resolved_at: new Date('2026-11-30T14:00:00Z'),
        },
        now,
      ).resolution,
    ).toBe('breached');
    expect(
      ticketSlaState(
        { ...base, resolution_due_at: new Date('2026-11-30T11:00:00Z'), resolved_at: new Date('2026-11-30T10:30:00Z') },
        now,
      ).resolution,
    ).toBe('met');
  });

  it('enforces the ticket state machine', () => {
    expect(validTransition('open', 'assigned')).toBe(true);
    expect(validTransition('closed', 'open')).toBe(false);
    expect(TICKET_TRANSITIONS.resolved).toContain('closed');
    expect(shouldEscalate('critical')).toBe(true);
    expect(shouldEscalate('normal')).toBe(false);
  });

  it('generates per-year document numbers', () => {
    expect(nextRegistrationNumber(41, 2026)).toBe('WR-2026-00042');
    expect(nextTicketNumber(0, 2027)).toBe('ST-2027-00001');
  });

  it('derives SLA due dates from hours', () => {
    expect(slaDue(new Date('2026-11-30T12:00:00Z'), 24)).toEqual(
      new Date('2026-12-01T12:00:00Z'),
    );
  });
});