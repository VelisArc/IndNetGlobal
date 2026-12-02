/**
 * Partner Relationship Management (PRM) pure business-math core.
 *
 * Every function is deterministic, dependency-free and easily unit-tested.
 * The service layer applies these to tenant-scoped persisted state.
 */

export type PartnerTier = 'bronze' | 'silver' | 'gold' | 'platinum';
export type PartnerClassification =
  | 'reseller'
  | 'distributor'
  | 'system_integrator'
  | 'value_added_reseller'
  | 'referral_partner'
  | 'consultant';
export type PartnerStatus = 'prospect' | 'active' | 'suspended' | 'terminated';
export type DealStatus =
  | 'registered'
  | 'accepted'
  | 'rejected'
  | 'in_pipeline'
  | 'won'
  | 'lost'
  | 'expired';
export type MdfProgramStatus = 'draft' | 'active' | 'suspended' | 'closed';
export type MdfClaimStatus =
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'paid'
  | 'clawed_back';
export type CertificationStatus = 'pending' | 'certified' | 'expired' | 'revoked';
export type LeadStatus =
  | 'new'
  | 'assigned'
  | 'contacted'
  | 'qualified'
  | 'converted'
  | 'rejected';

const TIER_ORDER: Record<PartnerTier, number> = {
  bronze: 0,
  silver: 1,
  gold: 2,
  platinum: 3,
};

const TIER_UPGRADE_THRESHOLD: Record<PartnerTier, { score: number; won: number; pipeline: number }> =
  {
    bronze: { score: 60, won: 3, pipeline: 50_000 },
    silver: { score: 70, won: 6, pipeline: 150_000 },
    gold: { score: 80, won: 12, pipeline: 500_000 },
    platinum: { score: 90, won: 25, pipeline: 1_500_000 },
  };

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Inputs for partner scoring.
 */
export interface PartnerScoreInput {
  tier: PartnerTier;
  status: PartnerStatus;
  totalRegisteredDeals: number;
  totalWonDeals: number;
  registeredPipelineValue: number;
  wonPipelineValue: number;
  certified: boolean;
  mdfSpentRatio: number; // 0..1 fraction of allocated MDF consumed
  avgDealCloseDays?: number; // lower is better
}

/**
 * Computes a 0-100 partner performance score.
 *
 * Weights: won pipeline value (35%), win rate (25%), score baseline from tier
 * (15%), certification (10%), MDF budget absorption (10%), deal velocity (5%).
 * Missing evidence never invents data — unknown values contribute zero rather
 * than a guessed number.
 */
export function partnerScore(input: PartnerScoreInput): number {
  const tierBase = TIER_ORDER[input.tier] / 3; // 0..1
  const tierPoints = tierBase * 15;

  const wonRate =
    input.totalRegisteredDeals > 0
      ? input.totalWonDeals / input.totalRegisteredDeals
      : 0;
  const winRatePoints = Math.min(wonRate, 1) * 25;

  const pipelineCap = 1_000_000;
  const pipelinePoints =
    Math.min(input.wonPipelineValue / pipelineCap, 1) * 35;

  const certificationPoints = (input.certified ? 1 : 0) * 10;
  const mdfPoints = Math.min(Math.max(input.mdfSpentRatio, 0), 1) * 10;

  // Velocity: faster closes score higher; no data means no points (never guess).
  let velocityPoints = 0;
  if (input.avgDealCloseDays != null && input.avgDealCloseDays > 0) {
    velocityPoints = Math.max(0, Math.min(1, 1 - input.avgDealCloseDays / 180)) * 5;
  }

  const activeMultiplier = input.status === 'active' ? 1 : input.status === 'suspended' ? 0.5 : 0.25;

  return round2(
    Math.min(100, (tierPoints + winRatePoints + pipelinePoints + certificationPoints + mdfPoints + velocityPoints) * activeMultiplier),
  );
}

/**
 * Whether a deal registration is still within its channel-protection window.
 * A registered deal protects the partner-sourced lead from channel conflict
 * until protectionExpiresOn. Returns false once expired or once the deal has
 * left the registered state.
 */
export function dealProtectionActive(
  deal: { status: DealStatus; protectionExpiresOn: Date | null },
  now: Date = new Date(),
): boolean {
  if (deal.status !== 'registered') return false;
  if (!deal.protectionExpiresOn) return false;
  return now.getTime() < new Date(deal.protectionExpiresOn).getTime();
}

/**
 * MDF program budget utilization and headroom.
 */
export interface MdfUtilization {
  totalBudget: number;
  allocatedBudget: number;
  spentBudget: number;
  availableBudget: number;
  utilizationPct: number;
  headroomPct: number;
  overCommitted: boolean;
}

export function mdfUtilization(program: {
  totalBudget: number;
  allocatedBudget: number;
  spentBudget: number;
}): MdfUtilization {
  const totalBudget = Number(program.totalBudget) || 0;
  const allocatedBudget = Number(program.allocatedBudget) || 0;
  const spentBudget = Number(program.spentBudget) || 0;
  const availableBudget = Math.max(0, totalBudget - spentBudget);
  const utilizationPct = totalBudget > 0 ? round2((spentBudget / totalBudget) * 100) : 0;
  const headroomPct = totalBudget > 0 ? round2((availableBudget / totalBudget) * 100) : 0;
  const overCommitted = allocatedBudget > totalBudget;
  return {
    totalBudget,
    allocatedBudget,
    spentBudget,
    availableBudget,
    utilizationPct,
    headroomPct,
    overCommitted,
  };
}

/**
 * Recommended tier progression for a partner based on score and business
 * outcomes. Returns the suggested tier and whether an upgrade/downgrade is
 * warranted versus the current tier.
 */
export interface TierRecommendation {
  currentTier: PartnerTier;
  recommendedTier: PartnerTier;
  action: 'upgrade' | 'downgrade' | 'hold';
  reasons: string[];
  meets: Record<string, boolean>;
}

export function tierRecommendation(
  currentTier: PartnerTier,
  input: {
    score: number;
    totalWonDeals: number;
    wonPipelineValue: number;
  },
): TierRecommendation {
  const reasons: string[] = [];
  const meets: Record<string, boolean> = {};
  let recommended: PartnerTier = currentTier;
  let action: 'upgrade' | 'downgrade' | 'hold' = 'hold';

  // Evaluate upgrades from highest eligible tier downward.
  const tiers: PartnerTier[] = ['platinum', 'gold', 'silver', 'bronze'];
  for (const tier of tiers) {
    if (TIER_ORDER[tier] <= TIER_ORDER[currentTier]) continue;
    const threshold = TIER_UPGRADE_THRESHOLD[tier];
    const scoreOk = input.score >= threshold.score;
    const wonOk = input.totalWonDeals >= threshold.won;
    const pipelineOk = input.wonPipelineValue >= threshold.pipeline;
    meets[tier] = scoreOk && wonOk && pipelineOk;
    if (meets[tier]) {
      recommended = tier;
      action = 'upgrade';
      reasons.push(`Qualifies for ${tier}: score ${input.score} >= ${threshold.score}, won ${input.totalWonDeals} >= ${threshold.won}, pipeline ${input.wonPipelineValue} >= ${threshold.pipeline}`);
      break;
    } else {
      reasons.push(`Not yet ${tier}: score ${scoreOk ? 'ok' : input.score + '/' + threshold.score}, won ${wonOk ? 'ok' : input.totalWonDeals + '/' + threshold.won}, pipeline ${pipelineOk ? 'ok' : input.wonPipelineValue + '/' + threshold.pipeline}`);
    }
  }

  // Downgrade consideration: sustained underperformance vs current tier floor.
  const currentThreshold = TIER_UPGRADE_THRESHOLD[currentTier];
  if (
    currentTier !== 'bronze' &&
    input.score < currentThreshold.score * 0.6 &&
    input.totalWonDeals < currentThreshold.won * 0.4
  ) {
    const lowerTiers: PartnerTier[] = ['platinum', 'gold', 'silver', 'bronze'];
    const currentIndex = lowerTiers.indexOf(currentTier);
    const lower = lowerTiers[currentIndex + 1];
    if (lower) {
      recommended = lower;
      action = 'downgrade';
      reasons.push(`Sustained underperformance vs ${currentTier} floor; recommend ${lower}`);
    }
  }

  return { currentTier, recommendedTier: recommended, action, reasons, meets };
}

/**
 * Round-robin lead distribution partner picker. Given eligible partners and
 * their current active-lead counts, returns the partner with the fewest active
 * leads, breaking ties by highest score. Returns null when no eligible
 * partner exists.
 */
export interface PartnerForLead {
  id: string;
  score: number;
  activeLeads: number;
}

export function roundRobinPartner(
  partners: PartnerForLead[],
): PartnerForLead | null {
  if (partners.length === 0) return null;
  return partners
    .slice()
    .sort((a, b) => a.activeLeads - b.activeLeads || b.score - a.score)[0];
}

/**
 * Win rate, average deal value and velocity summary for a set of deals.
 */
export interface DealSummary {
  total: number;
  won: number;
  lost: number;
  winRatePct: number;
  totalRegisteredValue: number;
  wonValue: number;
  averageWonValue: number;
  averageCloseDays: number | null;
}

export function dealSummary(deals: Array<{
  status: DealStatus;
  estimatedValue: number;
  actualValue?: number;
  registeredOn: Date | null;
  closedAt: Date | null;
}>): DealSummary {
  const total = deals.length;
  const won = deals.filter((d) => d.status === 'won').length;
  const lost = deals.filter((d) => d.status === 'lost').length;
  const winRatePct = total > 0 ? round2((won / total) * 100) : 0;
  const totalRegisteredValue = round2(deals.reduce((s, d) => s + Number(d.estimatedValue || 0), 0));
  const wonDeals = deals.filter((d) => d.status === 'won');
  const wonValue = round2(wonDeals.reduce((s, d) => s + Number(d.actualValue || d.estimatedValue || 0), 0));
  const averageWonValue = wonDeals.length > 0 ? round2(wonValue / wonDeals.length) : 0;

  const withVelocity = wonDeals.filter(
    (d) => d.registeredOn && d.closedAt,
  );
  let averageCloseDays: number | null = null;
  if (withVelocity.length > 0) {
    const days = withVelocity.map(
      (d) =>
        (new Date(d.closedAt!).getTime() - new Date(d.registeredOn!).getTime()) /
        (1000 * 60 * 60 * 24),
    );
    averageCloseDays = round2(days.reduce((s, v) => s + v, 0) / days.length);
  }

  return {
    total,
    won,
    lost,
    winRatePct,
    totalRegisteredValue,
    wonValue,
    averageWonValue,
    averageCloseDays,
  };
}

/**
 * Partner dashboard roll-up: score, tier recommendation, deal summary and MDF
 * position combined into one decision-ready view.
 */
export interface PartnerRollup {
  partnerId: string;
  score: number;
  tier: PartnerTier;
  tierRecommendation: TierRecommendation;
  deals: DealSummary;
  mdf: MdfUtilization;
  certified: boolean;
}

export function partnerRollup(inputs: {
  partnerId: string;
  tier: PartnerTier;
  status: PartnerStatus;
  totalRegisteredDeals: number;
  totalWonDeals: number;
  registeredPipelineValue: number;
  wonPipelineValue: number;
  certified: boolean;
  mdfSpentRatio: number;
  avgDealCloseDays?: number;
  deals: Array<{
    status: DealStatus;
    estimatedValue: number;
    actualValue?: number;
    registeredOn: Date | null;
    closedAt: Date | null;
  }>;
  mdf: { totalBudget: number; allocatedBudget: number; spentBudget: number };
}): PartnerRollup {
  const score = partnerScore({
    tier: inputs.tier,
    status: inputs.status,
    totalRegisteredDeals: inputs.totalRegisteredDeals,
    totalWonDeals: inputs.totalWonDeals,
    registeredPipelineValue: inputs.registeredPipelineValue,
    wonPipelineValue: inputs.wonPipelineValue,
    certified: inputs.certified,
    mdfSpentRatio: inputs.mdfSpentRatio,
    avgDealCloseDays: inputs.avgDealCloseDays,
  });
  const tierRec = tierRecommendation(inputs.tier, {
    score,
    totalWonDeals: inputs.totalWonDeals,
    wonPipelineValue: inputs.wonPipelineValue,
  });
  return {
    partnerId: inputs.partnerId,
    score,
    tier: inputs.tier,
    tierRecommendation: tierRec,
    deals: dealSummary(inputs.deals),
    mdf: mdfUtilization(inputs.mdf),
    certified: inputs.certified,
  };
}
