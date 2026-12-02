import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

@Entity('report_deliveries')
@Index(['organization_id', 'execution_id'])
@Index(['channel'])
@Index(['status'])
@Index(['sent_at'])
export class ReportDelivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  execution_id: string;

  @Column({ type: 'enum', enum: ['email', 'webhook', 'file', 'slack'] })
  channel: string;

  @Column({ length: 300 })
  recipient: string;

  @Column({ type: 'enum', enum: ['pending', 'sent', 'failed'], default: 'pending' })
  status: string;

  @Column({ nullable: true })
  sent_at: Date | null;

  @Column({ type: 'text', nullable: true })
  error_message: string | null;

  @CreateDateColumn()
  created_at: Date;
}
