import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Join row between a legal hold and a frozen record. */
@Entity('legal_hold_records')
@Index('UQ_legal_hold_record', ['organization_id', 'hold_id', 'record_id'], {
  unique: true,
})
@Index('IDX_legal_hold_record_hold', ['organization_id', 'hold_id'])
export class LegalHoldRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  hold_id: string;

  @Column('uuid')
  record_id: string;

  @Column({ type: Date })
  added_on: string;

  @Column({ type: Date, nullable: true })
  released_on: string | null;

  @CreateDateColumn()
  created_at: Date;
}
