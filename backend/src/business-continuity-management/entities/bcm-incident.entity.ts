import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { BcmPlan } from './bcm-plan.entity';

export enum BcmIncidentSeverity {
  SEV1 = 'sev1',
  SEV2 = 'sev2',
  SEV3 = 'sev3',
  SEV4 = 'sev4',
}

export enum BcmIncidentStatus {
  DECLARED = 'declared',
  ASSESSING = 'assessing',
  RESPONDING = 'responding',
  RECOVERING = 'recovering',
  RESOLVED = 'resolved',
  POST_INCIDENT = 'post_incident',
}

@Entity('bcm_incidents')
@Index(['organizationId', 'planId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'severity'])
export class BcmIncident {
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
  planId: string;

  @ManyToOne(() => BcmPlan, (p) => p.incidents, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'planId' })
  plan: BcmPlan;

  @Column()
  incidentCode: string;

  @Column()
  title: string;

  @Column({ type: 'enum', enum: BcmIncidentSeverity, default: BcmIncidentSeverity.SEV3 })
  severity: BcmIncidentSeverity;

  @Column({ type: 'enum', enum: BcmIncidentStatus, default: BcmIncidentStatus.DECLARED })
  status: BcmIncidentStatus;

  @Column({ nullable: true })
  declaredAt: Date;

  @Column({ nullable: true })
  resolvedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  impact: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  activationReason: string;

  @Column({ type: 'jsonb', nullable: true })
  recoveryActions: any[];

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  rtoAchievedHours: number;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  dataLossHours: number;

  @Column({ type: 'jsonb', nullable: true })
  postIncidentReview: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
