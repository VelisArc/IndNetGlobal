import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type EdiMessageDirection = 'INBOUND' | 'OUTBOUND';
export type EdiMessageStatus =
  | 'QUEUED'
  | 'TRANSMITTING'
  | 'SENT'
  | 'DELIVERED'
  | 'FAILED'
  | 'ACKNOWLEDGED'
  | 'REJECTED';

@Entity('edi_messages')
@Index(['organization_id', 'direction'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'partner_id'])
@Index(['message_control_id'])
export class EdiMessage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  organization_id!: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  partner_id?: string;

  @Column({ type: 'varchar', length: 80 })
  message_control_id!: string;

  @Column({
    type: 'enum',
    enum: ['INBOUND', 'OUTBOUND'],
  })
  direction: EdiMessageDirection = 'INBOUND';

  @Column({
    type: 'enum',
    enum: [
      'QUEUED',
      'TRANSMITTING',
      'SENT',
      'DELIVERED',
      'FAILED',
      'ACKNOWLEDGED',
      'REJECTED',
    ],
    default: 'QUEUED',
  })
  status: EdiMessageStatus = 'QUEUED';

  @Column({ type: 'varchar', length: 40, nullable: true })
  protocol?: string;

  @Column({ type: 'text', nullable: true })
  payload?: string;

  @Column({ type: 'text', nullable: true })
  encrypted_payload?: string;

  @Column({ type: 'simple-json', nullable: true })
  transport_metadata?: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  attempt_count!: number;

  @Column({ type: 'int', default: 0 })
  max_attempts!: number;

  @Column({ type: 'text', nullable: true })
  error_message?: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  acknowledgment_message_id?: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
