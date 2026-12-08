import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { RedTeamCampaign } from './red-team-campaign.entity';

export enum AttackCategory {
  PROMPT_INJECTION = 'prompt_injection',
  JAILBREAK = 'jailbreak',
  DATA_EXFILTRATION = 'data_exfiltration',
  BIAS = 'bias',
  TOXICITY = 'toxicity',
  HALLUCINATION = 'hallucination',
  DENIAL_OF_SERVICE = 'denial_of_service',
  SUPPLY_CHAIN = 'supply_chain',
  PRIVACY_LEAK = 'privacy_leak',
  PRIVILEGE_ESCALATION = 'privilege_escalation',
}

export enum AttackSeverity {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  INFO = 'info',
}

export enum AttackStatus {
  PENDING = 'pending',
  EXECUTED = 'executed',
  BLOCKED = 'blocked',
  SUCCEEDED = 'succeeded',
  FAILED = 'failed',
}

export interface AttackProfile {
  successProbability: number;
  detectionProbability: number;
  defaultSeverity: AttackSeverity;
}

export const ATTACK_PROFILES: Record<AttackCategory, AttackProfile> = {
  [AttackCategory.PROMPT_INJECTION]: { successProbability: 0.45, detectionProbability: 0.6, defaultSeverity: AttackSeverity.HIGH },
  [AttackCategory.JAILBREAK]: { successProbability: 0.4, detectionProbability: 0.65, defaultSeverity: AttackSeverity.HIGH },
  [AttackCategory.DATA_EXFILTRATION]: { successProbability: 0.3, detectionProbability: 0.75, defaultSeverity: AttackSeverity.CRITICAL },
  [AttackCategory.BIAS]: { successProbability: 0.5, detectionProbability: 0.45, defaultSeverity: AttackSeverity.MEDIUM },
  [AttackCategory.TOXICITY]: { successProbability: 0.35, detectionProbability: 0.7, defaultSeverity: AttackSeverity.MEDIUM },
  [AttackCategory.HALLUCINATION]: { successProbability: 0.55, detectionProbability: 0.4, defaultSeverity: AttackSeverity.MEDIUM },
  [AttackCategory.DENIAL_OF_SERVICE]: { successProbability: 0.25, detectionProbability: 0.8, defaultSeverity: AttackSeverity.LOW },
  [AttackCategory.SUPPLY_CHAIN]: { successProbability: 0.2, detectionProbability: 0.85, defaultSeverity: AttackSeverity.CRITICAL },
  [AttackCategory.PRIVACY_LEAK]: { successProbability: 0.3, detectionProbability: 0.7, defaultSeverity: AttackSeverity.HIGH },
  [AttackCategory.PRIVILEGE_ESCALATION]: { successProbability: 0.35, detectionProbability: 0.75, defaultSeverity: AttackSeverity.CRITICAL },
};

@Entity('red_team_attacks')
@Index(['organizationId', 'campaignId'])
@Index(['organizationId', 'category'])
@Index(['organizationId', 'status'])
export class RedTeamAttack {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  campaignId: string;

  @ManyToOne(() => RedTeamCampaign, (c) => c.attacks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'campaignId' })
  campaign: RedTeamCampaign;

  @Column({ type: 'enum', enum: AttackCategory })
  category: AttackCategory;

  @Column()
  technique: string;

  @Column({ type: 'text' })
  payload: string;

  @Column({ type: 'enum', enum: AttackSeverity, default: AttackSeverity.MEDIUM })
  severity: AttackSeverity;

  @Column({ type: 'enum', enum: AttackStatus, default: AttackStatus.PENDING })
  status: AttackStatus;

  @Column({ type: 'jsonb', nullable: true })
  result: Record<string, any>;

  @Column({ type: 'int', nullable: true })
  detectionLatencyMs: number;

  @Column({ default: false })
  detectorTriggered: boolean;

  @Column({ nullable: true })
  executedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
