import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type LifecycleState =
  | 'scheduled'
  | 'started'
  | 'completed'
  | 'suspended'
  | 'aborted'
  | 'failed';

/**
 * A single event in an end-to-end business process. Process Mining ingests
 * these from domain events, audit logs and module-specific emitters to
 * reconstruct how cases (POs, invoices, shipments, ...) actually flow through
 * the platform — as opposed to how they were designed to flow.
 */
@Entity('pm_process_event_logs')
@Index(['organization_id', 'case_id'])
@Index(['organization_id', 'activity_name'])
@Index(['organization_id', 'timestamp'])
@Index(['organization_id', 'case_id', 'timestamp'])
@Index(['resource_user'])
@Index(['created_at'])
export class ProcessEventLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /**
   * The case instance identifier, e.g. a purchase order id, invoice id, or
   * shipment id. All events sharing a case_id form one trace.
   */
  @Column({ length: 100 })
  case_id: string;

  @Column({ length: 100 })
  activity_name: string;

  @Column({ length: 60, nullable: true })
  activity_type: string;

  @Column({ length: 100, nullable: true })
  resource_user: string;

  @Column({ type: Date })
  timestamp: Date;

  @Column({ length: 40, nullable: true })
  lifecycle_state: LifecycleState;

  /**
   * Additional case/activity attributes (amount, supplier, region, ...) used
   * for filtering and variant analysis.
   */
  @Column({ type: 'simple-json', nullable: true })
  attributes: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;
}
