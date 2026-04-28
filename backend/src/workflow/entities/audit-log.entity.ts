import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { User } from '../../iam/entities/user.entity';

@Entity('audit_logs')
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'actor_id' })
  actor: User;

  @Column()
  action: string; // e.g., 'CREATE_PO', 'APPROVE_BUDGET'

  @Column()
  entity_type: string;

  @Column()
  entity_id: string;

  @Column({ nullable: true })
  ip_address: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: any;

  @CreateDateColumn()
  timestamp: Date;
}
