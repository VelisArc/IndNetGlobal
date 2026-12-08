import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type HazMatRegisterStatus = 'draft' | 'active' | 'retired';
export type HazMatSdsStatus = 'draft' | 'current' | 'superseded';
export type HazMatDeclarationStatus =
  | 'draft'
  | 'submitted'
  | 'accepted'
  | 'rejected';
export type HazMatStorageZoneType = 'general' | 'flammable' | 'corrosive' | 'toxic' | 'oxidizer' | 'restricted';

/**
 * The dangerous goods register: one row per UN number / proper shipping name
 * combination the organisation is authorised to handle, store or transport.
 */
@Entity('hazmat_register')
@Index('IDX_hazmat_register_org_status', ['organization_id', 'status'])
@Index('IDX_hazmat_register_un', ['un_number'])
@Index('UQ_hazmat_register_un_psn', ['organization_id', 'un_number', 'proper_shipping_name'], {
  unique: true,
})
export class HazMatRegister {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 4 })
  un_number: string;

  @Column({ length: 200 })
  proper_shipping_name: string;

  @Column({ length: 10 })
  hazmat_class: string;

  @Column({ length: 10, nullable: true })
  division: string | null;

  @Column({ length: 3 })
  packing_group: string;

  @Column({ type: 'simple-json', default: '[]' })
  labels: string[];

  @Column({ length: 100, nullable: true })
  emergency_phone: string | null;

  @Column({ type: 'text', default: '' })
  handling_instructions: string;

  @Column({ length: 20, default: 'active' })
  status: HazMatRegisterStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Safety Data Sheet (SDS) documents attached to a register entry, with version
 * control so a superseded SDS remains available for audit while the current
 * one drives compliance checks.
 */
@Entity('hazmat_sds')
@Index('IDX_hazmat_sds_org_register', ['organization_id', 'register_id'])
@Index('IDX_hazmat_sds_register_status', ['register_id', 'status'])
export class HazMatSds {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  register_id: string;

  @ManyToOne(() => HazMatRegister)
  @JoinColumn({ name: 'register_id' })
  register: HazMatRegister;

  @Column({ length: 200 })
  title: string;

  @Column({ length: 100, nullable: true })
  manufacturer: string | null;

  @Column({ type: 'text', default: '' })
  version: string;

  @Column({ length: 20, default: 'draft' })
  status: HazMatSdsStatus;

  @Column({ type: 'text', default: '' })
  document_url: string;

  @Column({ type: 'int', default: 0 })
  page_count: number;

  @Column({ type: Date, nullable: true })
  effective_from: Date | null;

  @Column({ type: Date, nullable: true })
  effective_to: Date | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * A dangerous goods shipping declaration for a consignment, generated from
 * the register and validated against transport-mode quantity limits.
 */
@Entity('hazmat_declaration')
@Index('IDX_hazmat_declaration_org_status', ['organization_id', 'status'])
@Index('IDX_hazmat_declaration_org_created', ['organization_id', 'created_at'])
@Index('UQ_hazmat_declaration_code', ['organization_id', 'declaration_code'], {
  unique: true,
})
export class HazMatDeclaration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  declaration_code: string;

  @Column({ length: 100, nullable: true })
  consignment_reference: string | null;

  @Column({ length: 20, default: 'draft' })
  status: HazMatDeclarationStatus;

  @Column({ length: 20 })
  transport_mode: string;

  @Column({ type: 'simple-json', default: '[]' })
  items: any[];

  @Column({ type: 'decimal', precision: 18, scale: 3, default: 0 })
  total_quantity_kg: number;

  @Column({ type: 'text', default: '' })
  emergency_response_instructions: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ type: Date, nullable: true })
  submitted_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Incompatibility rules between UN danger classes: which classes must be
 * segregated and the minimum separation distance per transport mode.
 */
@Entity('hazmat_incompatibility')
@Index('UQ_hazmat_incompatibility_pair', ['class_a', 'class_b', 'transport_mode'], {
  unique: true,
})
export class HazMatIncompatibility {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 10 })
  class_a: string;

  @Column({ length: 10 })
  class_b: string;

  @Column({ length: 20 })
  transport_mode: string;

  @Column({ type: 'int' })
  min_segregation_distance_meters: number;

  @Column({ type: 'text', default: '' })
  reason: string;

  @Column({ default: true })
  active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Warehouse storage zones with segregation characteristics, used to determine
 * where a dangerous goods item may be stored and whether it must be isolated
 * from other classes.
 */
@Entity('hazmat_storage_zone')
@Index('IDX_hazmat_storage_zone_org', ['organization_id', 'zone_code'])
@Index('UQ_hazmat_storage_zone_org_code', ['organization_id', 'zone_code'], {
  unique: true,
})
export class HazMatStorageZone {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  zone_code: string;

  @Column({ length: 40 })
  zone_type: HazMatStorageZoneType;

  @Column({ type: 'simple-json', default: '[]' })
  allowed_classes: string[];

  @Column({ type: 'simple-json', default: '[]' })
  prohibited_classes: string[];

  @Column({ type: 'int', nullable: true })
  max_quantity_kg: number | null;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ default: true })
  active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
