import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CIRCUIT_STATE = ['closed', 'open', 'half_open'] as const;

export type CircuitState = (typeof CIRCUIT_STATE)[number];

@Entity('webhook_circuits')
@Index('UQ_webhook_circuits_endpoint', ['endpoint_url'], { unique: true })
@Index('IDX_webhook_circuits_state', ['state'])
export class WebhookCircuit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 500 })
  endpoint_url: string;

  @Column({ type: 'varchar', length: 20, default: 'closed' })
  state: CircuitState;

  @Column({ type: 'int', default: 0 })
  failures: number;

  @Column({ type: 'int', default: 0 })
  successes: number;

  @Column({ type: 'int', default: 5 })
  failure_threshold: number;

  @Column({ type: 'int', default: 3 })
  success_threshold: number;

  @Column({ type: 'int', default: 60 })
  timeout_seconds: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  opened_at: Date | null;

  @Column({ type: 'timestamp with time zone', nullable: true })
  half_open_at: Date | null;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_failure_at: Date | null;

  @Column({ type: 'text', default: '' })
  last_error: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
