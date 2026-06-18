import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('procurement_approval_steps')
@Index(['policy_id'])
export class ApprovalStep {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  policy_id: string;

  @Column()
  step_number: number;

  @Column({ length: 100 })
  approver_type: string;

  @Index()
  @Column({ nullable: true })
  approver_user_id: string;

  @Column({ nullable: true })
  approver_role: string;

  @Column({ default: false })
  can_delegate: boolean;

  @Column({ default: false })
  can_escalate: boolean;

  @Column({ nullable: true })
  escalation_to: string;

  @Column({ default: false })
  requires_all: boolean;

  @Column({ nullable: true })
  condition_expression: string;

  @CreateDateColumn()
  created_at: Date;
}
