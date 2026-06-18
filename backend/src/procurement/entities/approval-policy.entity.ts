import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('procurement_approval_policies')
@Index(['organization_id'])
export class ApprovalPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  rules: {
    min_amount: number;
    max_amount: number;
    categories: string[];
    required_approvers: number;
    escalation_after_hours: number;
  };

  // TODO: Migrate from simple-json to jsonb with GIN index for better query performance

  @Column({ type: 'simple-json', nullable: true })
  approval_chain: any[];

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
