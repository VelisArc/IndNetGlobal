import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { RedTeamCampaign } from './red-team-campaign.entity';
import {
  AttackCategory,
  AttackSeverity,
  AttackStatus,
  ATTACK_PROFILES,
} from './red-team.enums';
import type { AttackProfile } from './red-team.enums';

export {
  AttackCategory,
  AttackSeverity,
  AttackStatus,
  ATTACK_PROFILES,
};
export type { AttackProfile };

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
