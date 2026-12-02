import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Risk } from './risk.entity';

export const MITIGATION_STATUSES = ['planned', 'in_progress', 'completed', 'blocked', 'cancelled'] as const;
export type MitigationStatus = (typeof MITIGATION_STATUSES)[number];

@Entity('rm_risk_mitigations')
@Index(['risk_id'])
@Index(['status'])
export class RiskMitigation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  risk_id: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 160, nullable: true })
  owner: string | null;

  @Column({ type: Date, nullable: true })
  due_date: Date | null;

  @Column({
    type: 'varchar',
    length: 30,
    default: 'planned',
  })
  status: MitigationStatus;

  @Column({ type: 'int', default: 0 })
  progress_percent: number;

  @Column({ type: 'text', default: '' })
  evidence_url: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @ManyToOne(() => Risk, (risk) => risk.mitigations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'risk_id' })
  risk: Risk;
}
