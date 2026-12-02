/**
 * Pure arithmetic for referral and affiliate programmes.
 * No Nest, TypeORM or database imports live here.
 */

export type ReferralStatus =
  | 'pending'
  | 'qualified'
  | 'rewarded'
  | 'rejected'
  | 'expired';
export type RewardType = 'credit' | 'cash' | 'gift_card' | 'percentage';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function daysBetween(asOf: string | Date, target: string | Date): number {
  const start = new Date(asOf).getTime();
  const end = new Date(target).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.ceil((end - start) / 86400000);
}

/** A referral still inside its attribution window can qualify. */
export function isWithinAttribution(
  expiresAt: string | Date | null | undefined,
  asOf: string | Date = new Date(),
): boolean {
  if (!expiresAt) return true;
  return daysBetween(asOf, expiresAt) >= 0;
}

/** Block self-referral so a referrer cannot reward themselves. */
export function isSelfReferral(referrerRef: string, referredRef: string): boolean {
  if (!referrerRef || !referredRef) return false;
  return String(referrerRef).trim().toLowerCase() === String(referredRef).trim().toLowerCase();
}

export interface RewardResult {
  reward: number;
  basis: 'fixed' | 'percentage';
}

/**
 * Fixed reward types pay a flat amount; the percentage type pays a share of
 * the qualifying order value. The reward is never negative.
 */
export function computeReward(
  rewardType: RewardType | string,
  rewardAmount: number,
  qualifyingAmount: number,
): RewardResult {
  const amount = Math.max(0, round2(Number(rewardAmount) || 0));
  if (rewardType === 'percentage') {
    const base = Math.max(0, round2(Number(qualifyingAmount) || 0));
    return { reward: round2((base * amount) / 100), basis: 'percentage' };
  }
  return { reward: amount, basis: 'fixed' };
}

/** A referral qualifies only when the order meets the minimum threshold. */
export function canQualify(qualifyingAmount: number, minQualifying: number): boolean {
  const order = Math.max(0, round2(Number(qualifyingAmount) || 0));
  const min = Math.max(0, round2(Number(minQualifying) || 0));
  return order >= min && order > 0;
}

export interface ReferralStatsInput {
  status: string;
  reward_amount: number;
  referrer_ref: string;
}

export interface ReferralStats {
  total: number;
  pending: number;
  qualified: number;
  rewarded: number;
  rejected: number;
  expired: number;
  conversion_pct: number;
  reward_pct: number;
  total_reward_value: number;
}

/** Funnel statistics over a programme's referrals. */
export function referralStats(referrals: ReferralStatsInput[]): ReferralStats {
  const rows = referrals || [];
  const count = (status: string) => rows.filter((row) => row.status === status).length;
  const rewarded = count('rewarded');
  const qualified = count('qualified');
  const total = rows.length;
  return {
    total,
    pending: count('pending'),
    qualified,
    rewarded,
    rejected: count('rejected'),
    expired: count('expired'),
    conversion_pct: total > 0 ? round2((rewarded / total) * 100) : 0,
    reward_pct:
      qualified + rewarded > 0 ? round2((rewarded / (qualified + rewarded)) * 100) : 0,
    total_reward_value: round2(
      rows
        .filter((row) => row.status === 'rewarded')
        .reduce((sum, row) => sum + Math.max(0, Number(row.reward_amount) || 0), 0),
    ),
  };
}

export interface LeaderboardRow {
  referrer_ref: string;
  rewarded: number;
  reward_value: number;
}

/** Top referrers ranked by rewarded count then value. */
export function leaderboard(
  referrals: ReferralStatsInput[],
  limit = 10,
): LeaderboardRow[] {
  const map = new Map<string, LeaderboardRow>();
  for (const row of referrals || []) {
    if (row.status !== 'rewarded') continue;
    const ref = String(row.referrer_ref || '');
    if (!ref) continue;
    const entry = map.get(ref) || { referrer_ref: ref, rewarded: 0, reward_value: 0 };
    entry.rewarded += 1;
    entry.reward_value = round2(
      entry.reward_value + Math.max(0, Number(row.reward_amount) || 0),
    );
    map.set(ref, entry);
  }
  return Array.from(map.values())
    .sort((a, b) => b.rewarded - a.rewarded || b.reward_value - a.reward_value)
    .slice(0, Math.max(0, Math.trunc(limit)));
}

/** Server-side referral code: stable, sortable and unique per sequence. */
export function referralCode(
  prefix: string,
  sequence: number,
  date: Date | string,
): string {
  const stamp = new Date(date).toISOString().slice(0, 10).replace(/-/g, '');
  return `${String(prefix || 'REF').toUpperCase()}-${stamp}-${String(
    Math.max(0, Math.trunc(sequence)),
  ).padStart(6, '0')}`;
}

/** Attribution deadline for a new referral given a window in days. */
export function attributionDeadline(
  createdAt: Date | string,
  windowDays: number,
): Date | null {
  const base = new Date(createdAt).getTime();
  if (!Number.isFinite(base)) return null;
  const days = Math.max(0, Math.trunc(Number(windowDays) || 0));
  if (days === 0) return null;
  return new Date(base + days * 86400000);
}