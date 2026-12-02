/**
 * Cash pooling & liquidity math.
 *
 * Pure, deterministic functions for computing sweep amounts, target gaps,
 * liquidity positions by currency and pool sweep eligibility. All amounts are
 * rounded to 2 decimals and negative results are clamped to zero unless the
 * caller explicitly wants a signed shortfall.
 */

export type PoolAccountView = {
  id: string;
  poolId: string | null;
  accountRole: 'header' | 'participant';
  currency: string;
  currentBalance: number;
  targetBalance: number;
  availableBalance: number;
};

export type CashPoolView = {
  id: string;
  poolType: 'physical' | 'notional';
  baseCurrency: string;
  targetBalance: number;
  minimumBalance: number;
  maximumBalance: number;
  sweepThreshold: number;
  autoSweep: boolean;
  status: string;
};

export type SweepCandidate = {
  accountId: string;
  accountNumber: string;
  bankName: string;
  currency: string;
  direction: 'to_header' | 'from_header';
  amount: number;
  reason: string;
  priority: number;
};

export type LiquidityPositionView = {
  currency: string;
  totalBalance: number;
  availableBalance: number;
  sweptToday: number;
  poolCount: number;
  accountCount: number;
  forecastShortfall: number;
};

export type ForecastView = {
  forecastDate: string;
  currency: string;
  projectedBalance: number;
  projectedInflow: number;
  projectedOutflow: number;
  confidence: number;
};

const CENT = 100;

function round2(value: number): number {
  return Math.round(value * CENT) / CENT;
}

/** Clamp a value to be non-negative. */
export function nonNegative(value: number): number {
  return Math.max(0, round2(value));
}

/**
 * Compute the sweep amount for a participant account relative to its target.
 * Returns a positive amount to sweep to the header when the account is above
 * target, or a negative amount (funds needed from header) when below target.
 */
export function computeSweepAmount(account: PoolAccountView): number {
  const excess = round2(account.currentBalance - account.targetBalance);
  return round2(excess);
}

/**
 * Determine whether a physical pool's header should sweep given the current
 * header balance versus the pool's minimum and maximum bounds.
 */
export function shouldSweepHeader(pool: CashPoolView, headerBalance: number): boolean {
  if (pool.status !== 'active' || !pool.autoSweep) return false;
  if (headerBalance <= pool.minimumBalance) return false;
  const aboveMax = headerBalance > pool.maximumBalance;
  const aboveThreshold = headerBalance - pool.targetBalance >= pool.sweepThreshold;
  return aboveMax || aboveThreshold;
}

/**
 * Build sweep candidates for all participant accounts of a pool. Accounts
 * above target sweep to the header; accounts below target request funds from
 * the header (only when the header can cover it).
 */
export function buildSweepCandidates(
  pool: CashPoolView,
  accounts: PoolAccountView[],
  headerBalance: number,
): SweepCandidate[] {
  const header = accounts.find((a) => a.accountRole === 'header');
  const participants = accounts.filter((a) => a.accountRole === 'participant');

  const candidates: SweepCandidate[] = [];

  for (const participant of participants) {
    if (participant.currency !== pool.baseCurrency) continue;
    const sweepAmount = computeSweepAmount(participant);
    if (sweepAmount > 0) {
      candidates.push({
        accountId: participant.id,
        accountNumber: participant.accountNumber ?? '',
        bankName: participant.bankName ?? '',
        currency: participant.currency,
        direction: 'to_header',
        amount: sweepAmount,
        reason: 'Above target balance',
        priority: 1,
      });
    } else if (sweepAmount < 0 && header) {
      const needed = round2(-sweepAmount);
      const room = round2(header.currentBalance - header.minimumBalance);
      if (room >= needed && shouldSweepHeader(pool, header.currentBalance)) {
        candidates.push({
          accountId: header.id,
          accountNumber: header.accountNumber ?? '',
          bankName: header.bankName ?? '',
          currency: header.currency,
          direction: 'from_header',
          amount: needed,
          reason: 'Participant below target, header has capacity',
          priority: 2,
        });
      }
    }
  }

  candidates.sort((a, b) => b.priority - a.priority || b.amount - a.amount);
  return candidates;
}

/**
 * Aggregate liquidity positions by currency across accounts.
 */
export function aggregateLiquidityByCurrency(
  accounts: PoolAccountView[],
): LiquidityPositionView[] {
  const byCurrency = new Map<string, LiquidityPositionView>();

  for (const account of accounts) {
    const existing = byCurrency.get(account.currency);
    const entry: LiquidityPositionView = existing ?? {
      currency: account.currency,
      totalBalance: 0,
      availableBalance: 0,
      sweptToday: 0,
      poolCount: 0,
      accountCount: 0,
      forecastShortfall: 0,
    };
    entry.totalBalance = round2(entry.totalBalance + account.currentBalance);
    entry.availableBalance = round2(entry.availableBalance + account.availableBalance);
    entry.accountCount += 1;
    if (account.poolId) entry.poolCount += 1;
    byCurrency.set(account.currency, entry);
  }

  return Array.from(byCurrency.values()).sort((a, b) =>
    b.totalBalance - a.totalBalance,
  );
}

/**
 * Compute the target gap (target - current) per pool. Positive means the pool
 * is below target and needs funding; negative means it is above target.
 */
export function computePoolTargetGap(pool: CashPoolView, currentBalance: number): number {
  return round2(pool.targetBalance - currentBalance);
}

/**
 * Project a simple liquidity forecast from a starting balance plus known
 * inflows and outflows.
 */
export function projectForecast(
  startBalance: number,
  inflows: number[],
  outflows: number[],
): { projectedBalance: number; projectedInflow: number; projectedOutflow: number } {
  const totalInflow = round2(inflows.reduce((sum, v) => sum + v, 0));
  const totalOutflow = round2(outflows.reduce((sum, v) => sum + v, 0));
  const projectedBalance = round2(startBalance + totalInflow - totalOutflow);
  return { projectedBalance, projectedInflow: totalInflow, projectedOutflow: totalOutflow };
}

/** Confidence band for a forecast based on horizon days. */
export function confidenceByHorizon(horizonDays: number): number {
  if (horizonDays <= 7) return 95;
  if (horizonDays <= 30) return 85;
  if (horizonDays <= 90) return 70;
  return 50;
}

export { round2, nonNegative, computeSweepAmount, shouldSweepHeader, buildSweepCandidates, aggregateLiquidityByCurrency, computePoolTargetGap, projectForecast, confidenceByHorizon };
