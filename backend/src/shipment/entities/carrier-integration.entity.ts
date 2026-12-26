import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('shipment_carrier_integrations')
@Index(['organization_id'])
@Index('UQ_carrier_rotation_parent', ['rotation_parent_id'], { unique: true })
@Index('IDX_carrier_rotation_root', ['rotation_root_id'])
export class CarrierIntegration {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column({ length: 100 }) carrier: string;
  @Column({ length: 64, select: false }) secret_hash: string;
  @Column() created_by: string;
  @Column({ nullable: true }) revoked_at: Date | null;
  @Column({ nullable: true }) expires_at: Date | null;
  @Column('uuid', { nullable: true }) rotation_parent_id: string | null;
  @Column('uuid', { nullable: true }) rotation_root_id: string | null;
  @CreateDateColumn() created_at: Date;
}

@Entity('shipment_carrier_events')
@Index('UQ_carrier_event_request', ['integration_id', 'event_id'], { unique: true })
@Index(['organization_id', 'shipment_id'])
export class CarrierEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column() integration_id: string;
  @Column() shipment_id: string;
  @Column({ length: 150 }) event_id: string;
  @Column({ length: 64 }) request_hash: string;
  @Column({ length: 50 }) status: string;
  @Column({ length: 20, default: 'applied' }) outcome: 'applied' | 'stale';
  @Column({ nullable: true }) occurred_at: Date | null;
  @CreateDateColumn() created_at: Date;
}
