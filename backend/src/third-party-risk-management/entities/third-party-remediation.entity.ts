import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { ThirdParty } from './third-party.entity';

export enum RemediationStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  RESOLVED = 'resolved',
  ACCEPTED_RISK = 'accepted_risk',
}

export enum RemediationPriority {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

@Entity('third_party_remediations')
@Index(['organizationId', 'partyId'])
@Index(['organizationId', 'status'])
export class ThirdPartyRemediation {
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
  partyId: string;

  @ManyToOne(() => ThirdParty, (p) => p.remediations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'partyId' })
  party: ThirdParty;

  @Column({ type: 'uuid', nullable: true })
  assessmentId: string;

  @Column({ type: 'uuid', nullable: true })
  monitoringEventId: string;

  @Column()
  action: string;

  @Column({ nullable: true })
  owner: string;

  @Column({ nullable: true })
  dueDate: Date;

  @Column({ type: 'enum', enum: RemediationPriority, default: RemediationPriority.MEDIUM })
  priority: RemediationPriority;

  @Column({ type: 'enum', enum: RemediationStatus, default: RemediationStatus.OPEN })
  status: RemediationStatus;

  @Column({ type: 'text', nullable: true })
  verificationNotes: string;

  @Column({ nullable: true })
  resolvedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
