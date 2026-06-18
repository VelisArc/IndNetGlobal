import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('procurement_approvals')
@Index(['organization_id'])
@Index(['resource_type', 'resource_id'])
@Index(['status'])
export class Approval {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  resource_type: string;

  @Column()
  resource_id: string;

  @Index()
  @Column({ nullable: true })
  requested_by_user_id: string;

  @Index()
  @Column({ nullable: true })
  approver_user_id: string;

  @Column({ default: 'pending', length: 30 })
  status: string;

  @Column({ length: 50, default: 'normal' })
  priority: string;

  @Column({ type: 'text', nullable: true })
  comment: string;

  @Index()
  @Column({ nullable: true })
  policy_id: string;

  @Column({ nullable: true })
  decided_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  delegated_to_user_id: string;

  @Column({ nullable: true })
  delegated_at: Date;

  @Column({ type: 'text', nullable: true })
  escalation_reason: string;

  @Column({ nullable: true })
  escalated_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
