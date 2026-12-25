import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const INCIDENT_TYPES = [
  'delay',
  'customs',
  'damage',
  'loss',
  'other',
] as const;
export const INCIDENT_STATUSES = [
  'open',
  'investigating',
  'resolved',
  'cancelled',
] as const;
export type IncidentType = (typeof INCIDENT_TYPES)[number];
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

@Entity('shipment_incidents')
@Index('IDX_shipment_incidents_workspace', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_shipment_incidents_shipment', ['shipment_id', 'created_at'])
@Index('IDX_shipment_incidents_due', ['status', 'due_at', 'overdue_notified_at'])
@Index('UQ_shipment_incidents_active', ['shipment_id', 'type'], {
  unique: true,
  where: "\"status\" IN ('open', 'investigating')",
})
export class ShipmentIncident {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('varchar', { length: 36 }) shipment_id: string;
  @Column('varchar', { length: 20 }) type: IncidentType;
  @Column('varchar', { length: 20, default: 'open' }) status: IncidentStatus;
  @Column('text') description: string;
  @Column('varchar', { length: 36, nullable: true }) assignee_id: string;
  @Column({ nullable: true }) due_at: Date;
  @Column({ nullable: true }) overdue_notified_at: Date;
  @Column('varchar', { length: 36 }) created_by: string;
  @Column('text', { nullable: true }) resolution: string;
  @Column({ nullable: true }) resolved_at: Date;
  @Column({ default: 1 }) version: number;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('shipment_incident_events')
@Index('IDX_shipment_incident_events', [
  'organization_id',
  'incident_id',
  'created_at',
])
export class ShipmentIncidentEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('varchar', { length: 36 }) incident_id: string;
  @Column('varchar', { length: 36 }) actor_id: string;
  @Column('varchar', { length: 30 }) kind: string;
  @Column('text') note: string;
  @Column({ type: 'simple-json', nullable: true }) changes: Record<
    string,
    unknown
  >;
  @CreateDateColumn() created_at: Date;
}
