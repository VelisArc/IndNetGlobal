import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('feedback_events')
@Index('IDX_feedback_event_report', ['report_id', 'created_at', 'id'])
@Index('UQ_feedback_reply_request', ['report_id', 'request_id'], {
  unique: true,
})
export class FeedbackEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') report_id: string;
  @Column('varchar', { length: 30 }) kind: string;
  @Column('uuid', { nullable: true }) actor_id: string;
  @Column('uuid', { nullable: true }) request_id: string;
  @Column('varchar', { length: 30, nullable: true }) previous_status: string;
  @Column('varchar', { length: 30, nullable: true }) status: string;
  @Column('varchar', { length: 20, nullable: true }) priority: string;
  @Column('text', { nullable: true }) public_message: string;
  @CreateDateColumn() created_at: Date;
}
