import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ConflictException } from '@nestjs/common';

export const CRM_DEAL_STAGES = [
  'lead',
  'qualified',
  'proposal',
  'negotiation',
  'won',
  'lost',
] as const;
export type CrmDealStage = (typeof CRM_DEAL_STAGES)[number];

/** Stages that still count towards the open pipeline. */
export const CRM_OPEN_STAGES = ['lead', 'qualified', 'proposal', 'negotiation'] as const;
export type CrmOpenStage = (typeof CRM_OPEN_STAGES)[number];

export const CRM_TERMINAL_STAGES = ['won', 'lost'] as const;
export type CrmTerminalStage = (typeof CRM_TERMINAL_STAGES)[number];

export const CRM_LOSS_REASONS = [
  'pricing',
  'competitor',
  'budget_cut',
  'no_decision',
  'feature_gap',
  'timeline',
  'other',
] as const;
export type CrmLossReason = (typeof CRM_LOSS_REASONS)[number];

export const CRM_DEAL_TRANSITIONS: Record<CrmDealStage, readonly CrmDealStage[]> = {
  lead: ['qualified', 'lost'],
  qualified: ['lead', 'proposal', 'lost'],
  proposal: ['qualified', 'negotiation', 'lost'],
  negotiation: ['proposal', 'won', 'lost'],
  won: [],
  lost: [],
};

/** Default win probability per stage; owners may override per deal. */
export const STAGE_PROBABILITY: Record<CrmDealStage, number> = {
  lead: 10,
  qualified: 25,
  proposal: 50,
  negotiation: 75,
  won: 100,
  lost: 0,
};

export function isTerminalDealStage(stage: string): boolean {
  return (CRM_TERMINAL_STAGES as readonly string[]).includes(stage);
}

export function isOpenDealStage(stage: string): boolean {
  return (CRM_OPEN_STAGES as readonly string[]).includes(stage);
}

/**
 * Stage moves are guarded rather than mapped: a deal can travel freely
 * between the four open stages, but a won or lost deal is settled and can
 * never be reopened. Callers that need the lost reason must supply it before
 * the transition is attempted (see `CrmService.moveStage`);
 */
export function assertDealStageTransition(
  current: string,
  next: string,
): void {
  if (isTerminalDealStage(current)) {
    throw new ConflictException(
      `A ${current} deal is settled and cannot be moved to ${next}`,
    );
  }
  if (next === current) {
    throw new ConflictException(`Deal is already in stage ${next}`);
  }
}

/**
 * A sales opportunity: one contact, one expected value, one stage. The deal
 * number is generated server-side (`CRM-YYYYMMDD-####`) and is unique per
 * organization, so it doubles as the human-facing reference in exports;
 */
@Entity('crm_deals')
@Check(
  'CHK_crm_deals_stage',
  "stage IN ('lead','qualified','proposal','negotiation','won','lost')",
)
@Check('CHK_crm_deals_probability', 'probability >= 0 AND probability <= 100')
@Check('CHK_crm_deals_amount', 'amount >= 0')
@Index('UQ_crm_deals_org_number', ['organization_id', 'deal_number'], {
  unique: true,
})
@Index('IDX_crm_deals_org_stage', ['organization_id', 'stage'])
@Index('IDX_crm_deals_org_contact', ['organization_id', 'contact_id'])
export class CrmDeal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** Server-generated business key: `CRM-YYYYMMDD-####`. */
  @Column({ length: 40 })
  deal_number: string;

  @Column({ length: 240 })
  title: string;

  @Column('uuid')
  contact_id: string;

  /** Denormalized counterparty label so the board reads without a join. */
  @Column({ length: 240, default: '' })
  supplier_name: string;

  @Column({ type: 'varchar', length: 20, default: 'lead' })
  stage: CrmDealStage;

  @Column({ type: 'int', default: 10 })
  probability: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: Date, nullable: true })
  expected_close_date: string | null;

  @Column({ type: Date, nullable: true })
  actual_close_date: string | null;

  @Column({ length: 300, nullable: true })
  lost_reason: string | null;

  /** Set when the deal was created from a competitive sourcing RFx award. */
  @Column('uuid', { nullable: true })
  source_rfx_id: string | null;

  @Column('uuid', { nullable: true })
  owner_user_id: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
