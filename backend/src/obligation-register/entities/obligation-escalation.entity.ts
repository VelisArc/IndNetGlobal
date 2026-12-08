import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ESCALATION_STATUS = ['open', 'acknowledged', 'resolved'] as const;
export type EscalationStatus = (typeof ESCALATION_STATUS)[number];

@Entity('obligation_escalations')
@Index('IDX_obligation_escalation_org', ['organization_id', 'status'])
@Index('IDX_obligation_escalation_obligation', ['organization_id', 'obligation_id'])
export class ObligationEscalation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  obligation_id: string;

  /** 1 = owner's manager, 2 = department head, 3 = executive sponsor. */
  @Column({ type: 'int', default: 1 })
  level: number;

  @Column({ length: 160, nullable: true })
  escalated_to: string;

  @Column({ type: 'text', nullable: true })
  reason: string;

  @Column({ length: 20, default: 'open' })
  status: EscalationStatus;

  @Column({ length: 120, nullable: true })
  acknowledged_by: string;

  @Column({ type: Date, nullable: true })
  acknowledged_at: Date;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;

  @Column({ type: Date })
  escalated_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
