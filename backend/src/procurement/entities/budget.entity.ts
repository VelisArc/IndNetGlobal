import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('core_budgets')
@Index(['organization_id'])
export class Budget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column('decimal', { precision: 15, scale: 2 })
  total_amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  spent_amount: number;

  @Index()
  @Column({ nullable: true })
  cost_center_id: string;

  @Column({ type: 'date' })
  start_date: string;

  @Column({ type: 'date' })
  end_date: string;

  @Column({ default: 'active', length: 20 })
  status: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
