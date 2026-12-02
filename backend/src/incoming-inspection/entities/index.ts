import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type InspectionLevel = 'I' | 'II' | 'III';
export type Disposition = 'accepted' | 'rejected' | 'pending';
export type InspectionStatus = 'draft' | 'in_progress' | 'completed';
export type LotStatus = 'pending' | 'inspected';
export type Severity = 'critical' | 'major' | 'minor';

/** An incoming inspection campaign for an item and supplier. */
@Entity('inspections')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
export class Inspection {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ name: 'item_ref', length: 120 })
  itemRef!: string;

  @Column({ name: 'supplier_ref', length: 120 })
  supplierRef!: string;

  @Column({ type: 'varchar', length: 10, default: 'II' })
  inspectionLevel!: InspectionLevel;

  @Column({ name: 'aql_pct', type: 'decimal', precision: 7, scale: 4, default: 2.5 })
  aqlPct!: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: InspectionStatus;

  @Column({ name: 'completed_at', type: Date, nullable: true })
  completedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** One received lot within an inspection, with its resolved sampling plan. */
@Entity('inspection_lots')
@Index(['organizationId'])
@Index(['organizationId', 'inspectionId'])
@Index(['organizationId', 'disposition'])
export class InspectionLot {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'inspection_id', type: 'uuid' })
  inspectionId!: string;

  @Column({ name: 'lot_ref', length: 120 })
  lotRef!: string;

  @Column({ name: 'lot_size' })
  lotSize!: number;

  @Column({ name: 'code_letter', length: 4 })
  codeLetter!: string;

  @Column({ name: 'sample_size' })
  sampleSize!: number;

  @Column({ name: 'accept_on' })
  acceptOn!: number;

  @Column({ name: 'reject_on' })
  rejectOn!: number;

  @Column({ name: 'defects_found', default: 0 })
  defectsFound!: number;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  disposition!: Disposition;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status!: LotStatus;

  @Column({ name: 'inspected_at', type: Date, nullable: true })
  inspectedAt?: Date | null;

  @Column({ name: 'inspected_by', length: 100, nullable: true })
  inspectedBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A counted defect within an inspected lot. */
@Entity('inspection_defects')
@Index(['organizationId'])
@Index(['organizationId', 'lotId'])
export class InspectionDefect {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'lot_id', type: 'uuid' })
  lotId!: string;

  @Column({ length: 120 })
  category!: string;

  @Column({ type: 'varchar', length: 20, default: 'minor' })
  severity!: Severity;

  @Column({ default: 1 })
  count!: number;

  @Column({ type: 'text', nullable: true })
  note?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** Append-only inspection timeline. */
@Entity('inspection_events')
@Index(['organizationId'])
@Index(['organizationId', 'inspectionId'])
export class InspectionEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'inspection_id', type: 'uuid' })
  inspectionId!: string;

  @Column({ name: 'lot_id', type: 'uuid', nullable: true })
  lotId?: string | null;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}