import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { EdiInterchange } from './edi-interchange.entity';
import { EdiSegment } from './edi-segment.entity';

export type EdiTransactionStatus =
  | 'RECEIVED'
  | 'PARSED'
  | 'VALIDATED'
  | 'TRANSLATED'
  | 'ACKNOWLEDGED'
  | 'ERRORED'
  | 'MAPPED'
  | 'REJECTED';

export type EdiTransactionType =
  | '850'
  | '810'
  | '856'
  | '997'
  | '855'
  | 'ORDERS'
  | 'INVOIC'
  | 'DESADV'
  | 'CONTRL'
  | 'OTHER';

@Entity('edi_transaction_sets')
@Index(['interchange_id', 'transaction_id'])
@Index(['organization_id', 'transaction_type'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'reference_number'])
export class EdiTransactionSet {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  organization_id!: string;

  @Column({ type: 'varchar', length: 100 })
  interchange_id!: string;

  @ManyToOne(() => EdiInterchange)
  @JoinColumn({ name: 'interchange_id' })
  interchange?: EdiInterchange;

  @Column({ type: 'varchar', length: 50 })
  transaction_id!: string;

  @Column({ type: 'varchar', length: 20 })
  transaction_type: EdiTransactionType = 'OTHER';

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  reference_number?: string;

  @Column({
    type: 'enum',
    enum: [
      'RECEIVED',
      'PARSED',
      'VALIDATED',
      'TRANSLATED',
      'ACKNOWLEDGED',
      'ERRORED',
      'MAPPED',
      'REJECTED',
    ],
    default: 'RECEIVED',
  })
  status: EdiTransactionStatus = 'RECEIVED';

  @Column({ type: 'simple-json', nullable: true })
  segments?: Array<{ id: string; code: string; elements: Array<string> }>;

  @Column({ type: 'simple-json', nullable: true })
  parsed_data?: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  validation_errors?: Array<{ segment: string; element: number; code: string; message: string }>;

  @Column({ type: 'text', nullable: true })
  mapped_entity_type?: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  mapped_entity_id?: string;

  @Column({ type: 'text', nullable: true })
  error_message?: string;

  @Column({ type: 'boolean', default: false })
  acknowledgment_required!: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  acknowledgment_id?: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @OneToMany(() => EdiSegment, (segment) => segment.transactionSet, { cascade: true })
  segmentsRel?: EdiSegment[];
}
