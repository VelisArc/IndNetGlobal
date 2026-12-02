import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
} from 'typeorm';
import { EdiTransaction } from './edi-transaction.entity';

@Entity('edi_segments')
@Index(['organizationId', 'transactionId', 'segmentOrder'])
export class EdiSegment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @ManyToOne(() => EdiTransaction)
  @JoinColumn({ name: 'transaction_id' })
  transaction!: EdiTransaction;

  @Column({ name: 'transaction_id' })
  transactionId!: string;

  @Column({ name: 'segment_id', length: 10 })
  segmentId!: string;

  @Column({ name: 'segment_order', default: 0 })
  segmentOrder!: number;

  @Column('simple-json', { nullable: true })
  elements?: Array<{ position: number; value: string; notes?: string }> | null;

  @Column('text', { nullable: true })
  rawData?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
