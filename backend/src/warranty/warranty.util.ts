import {
  TICKET_STATUSES,
  TICKET_TRANSITIONS,
  type TicketStatus,
} from './entities/warranty.entity';

export interface SlaSnapshot {
  response_hours: number;
  resolution_hours: number;
}

/** Warranty coverage runs to the same calendar day one day before the
 * anniversary of the sale date; Feb 29 sales land on Feb 28. */
export function computeWarrantyEnd(soldDate: Date, coverageMonths: number): Date {
  const start = new Date(
    Date.UTC(soldDate.getUTCFullYear(), soldDate.getUTCMonth(), soldDate.getUTCDate()),
  );
  const anniversary = new Date(start);
  anniversary.setUTCMonth(anniversary.getUTCMonth() + Math.max(1, coverageMonths));
  // `setUTCMonth` rolls overflow (e.g. Jan 31 + 1 month) forward; land on the
  // last day of the target month instead so coverage never overruns.
  if (anniversary.getUTCDate() !== start.getUTCDate()) {
    anniversary.setUTCDate(0);
  }
  anniversary.setUTCDate(anniversary.getUTCDate() - 1);
  return anniversary;
}

export function slaDue(from: Date, hours: number): Date {
  return new Date(from.getTime() + Math.max(1, hours) * 60 * 60 * 1000);
}

export type SlaState = 'on_track' | 'due_soon' | 'breached' | 'met' | 'not_applicable';

/**
 * SLA state for a live ticket. `met` applies when the milestone already
 * happened inside the window; terminal tickets never report breached.
 */
export function ticketSlaState(
  ticket: {
    status: TicketStatus;
    response_due_at: Date | null;
    resolution_due_at: Date | null;
    first_response_at: Date | null;
    resolved_at: Date | null;
  },
  now: Date = new Date(),
): { response: SlaState; resolution: SlaState } {
  const terminal = ticket.status === 'closed' || ticket.status === 'cancelled';
  const state = (due: Date | null, completedAt: Date | null): SlaState => {
    if (!due) return 'not_applicable';
    if (completedAt) return completedAt.getTime() <= due.getTime() ? 'met' : 'breached';
    if (terminal) return 'breached';
    const remainingMs = due.getTime() - now.getTime();
    if (remainingMs < 0) return 'breached';
    if (remainingMs <= 4 * 60 * 60 * 1000) return 'due_soon';
    return 'on_track';
  };
  return {
    response: state(ticket.response_due_at, ticket.first_response_at),
    resolution: state(ticket.resolution_due_at, ticket.resolved_at),
  };
}

export function isBreached(ticket: Parameters<typeof ticketSlaState>[0], now?: Date): boolean {
  const sla = ticketSlaState(ticket, now);
  return sla.response === 'breached' || sla.resolution === 'breached';
}

export function validTransition(from: TicketStatus, to: TicketStatus): boolean {
  return TICKET_TRANSITIONS[from].includes(to);
}

export function terminalTicket(status: TicketStatus): boolean {
  return status === 'closed' || status === 'cancelled';
}

/** WR-YYYY-NNNNN / ST-YYYY-NNNNN document numbers, per organisation. */
export function nextRegistrationNumber(existingMax: number, year: number): string {
  return `WR-${year}-${String(existingMax + 1).padStart(5, '0')}`;
}

export function nextTicketNumber(existingMax: number, year: number): string {
  return `ST-${year}-${String(existingMax + 1).padStart(5, '0')}`;
}

/** Critical/high tickets escalate to the Operations Center automatically. */
export function shouldEscalate(priority: string): boolean {
  return priority === 'critical' || priority === 'high';
}