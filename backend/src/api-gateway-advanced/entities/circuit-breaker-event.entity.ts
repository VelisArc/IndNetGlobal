import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('circuit_breaker_events')
@Index('IDX_cb_event_name', ['circuit_breaker_name'])
@Index('IDX_cb_event_type', ['event_type'])
@Index('IDX_cb_event_created', ['created_at'])
export class CircuitBreakerEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200 })
  circuit_breaker_name: string;

  @Column({ length: 20 })
  event_type: 'failure' | 'success' | 'reset' | 'half_open_attempt';

  @Column('text')
  message: string;

  @Column({ type: 'int', nullable: true })
  status_code: number | null;

  @Column({ length: 500, nullable: true })
  path: string | null;

  @Column({ length: 10, nullable: true })
  method: string | null;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any> | null;

  @Column({ length: 36, nullable: true })
  related_request_id: string | null;

  @CreateDateColumn()
  created_at: Date;
}