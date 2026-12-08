import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { RedTeamCampaign } from './red-team-campaign.entity';
import { AttackSeverity } from './red-team-attack.entity';

export enum FindingStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  REMEDIATED = 'remediated',
  FALSE_POSITIVE = 'false_positive',
  ACCEPTED_RISK = 'accepted_risk',
}

export enum FindingCategory {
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

@Entity('red_team_findings')
@Index(['organizationId', 'campaignId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'severity'])
export class RedTeamFinding {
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

  @ManyToOne(() => RedTeamCampaign, (c) => c.findings, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'campaignId' })
  campaign: RedTeamCampaign;

  @Column({ type: 'uuid', nullable: true })
  attackId: string;

  @Column()
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: AttackSeverity, default: AttackSeverity.MEDIUM })
  severity: AttackSeverity;

  @Column({ type: 'decimal', precision: 4, scale: 1, default: 0 })
  cvssScore: number;

  @Column({ type: 'enum', enum: FindingCategory, default: FindingCategory.PROMPT_INJECTION })
  category: FindingCategory;

  @Column({ type: 'jsonb', nullable: true })
  evidence: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  impact: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  recommendation: string;

  @Column({ type: 'enum', enum: FindingStatus, default: FindingStatus.OPEN })
  status: FindingStatus;

  @Column({ nullable: true })
  owner: string;

  @Column({ nullable: true })
  dueDate: Date;

  @Column({ nullable: true })
  resolvedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
