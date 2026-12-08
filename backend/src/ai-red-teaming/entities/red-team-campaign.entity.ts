import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn, OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { RedTeamAttack } from './red-team-attack.entity';
import { RedTeamFinding } from './red-team-finding.entity';

export enum RedTeamCampaignStatus {
  DRAFT = 'draft',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export enum RedTeamMethodology {
  OWASP_LLM = 'owasp_llm',
  MITRE_ATLAS = 'mitre_atlas',
  CUSTOM = 'custom',
}

export enum SafetyGrade {
  A = 'A',
  B = 'B',
  C = 'C',
  D = 'D',
  F = 'F',
}

@Entity('red_team_campaigns')
@Index(['organizationId', 'status'])
export class RedTeamCampaign {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column()
  campaignCode: string;

  @Column()
  name: string;

  @Column()
  targetModel: string;

  @Column({ nullable: true })
  modelVersion: string;

  @Column({ type: 'enum', enum: RedTeamCampaignStatus, default: RedTeamCampaignStatus.DRAFT })
  @Index()
  status: RedTeamCampaignStatus;

  @Column({ type: 'jsonb', nullable: true })
  scope: Record<string, any>;

  @Column({ nullable: true })
  owner: string;

  @Column({ nullable: true })
  scheduledAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ type: 'int', default: 0 })
  totalAttacks: number;

  @Column({ type: 'int', default: 0 })
  successfulAttacks: number;

  @Column({ type: 'int', default: 0 })
  detectedAttacks: number;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  attackSuccessRate: number;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  detectionRate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  safetyScore: number;

  @Column({ type: 'enum', enum: SafetyGrade, default: SafetyGrade.F })
  grade: SafetyGrade;

  @Column({ type: 'enum', enum: RedTeamMethodology, default: RedTeamMethodology.OWASP_LLM })
  methodology: RedTeamMethodology;

  @Column({ default: false })
  archived: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => RedTeamAttack, (a) => a.campaign)
  attacks: RedTeamAttack[];

  @OneToMany(() => RedTeamFinding, (f) => f.campaign)
  findings: RedTeamFinding[];
}
