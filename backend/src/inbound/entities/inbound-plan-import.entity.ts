import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** A completed import and its response are committed with the plans it created. */
@Entity('inventory_inbound_plan_imports')
@Index('UQ_inbound_plan_import_request', ['organization_id', 'client_request_id'], { unique: true })
export class InboundPlanImport {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') client_request_id: string;
  @Column({ length: 64 }) request_fingerprint: string;
  @Column('uuid') created_by: string;
  @Column({ type: 'simple-json', nullable: true }) result: {
    created_count: number;
    failed_count: number;
    created: Array<{ row: number; id: string; reference: string; sku: string }>;
    failed: Array<{ row: number; errors: string[] }>;
  } | null;
  @CreateDateColumn() created_at: Date;
}
