import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Index('IDX_quality_incidents_org_status', ['organization_id', 'status'])
@Index('IDX_quality_incidents_created', ['organization_id', 'created_at'])
@Entity('quality_incidents')
export class QualityIncident {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100, unique: true })
  incident_number: string;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ length: 50, default: 'reported' })
  status: 'reported' | 'investigating' | 'containment' | 'resolved' | 'closed' | 'archived';

  @Column({ length: 30, default: 'medium' })
  severity: 'minor' | 'medium' | 'major' | 'critical';

  @Column({ length: 50, default: 'quality' })
  category: 'quality' | 'safety' | 'compliance' | 'environmental' | 'other';

  @Column('uuid', { nullable: true })
  reported_by: string | null;

  @Column({ length: 200, default: '' })
  reported_by_name: string;

  @Column({ type: 'simple-json', default: '{}' })
  incident_location: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '[]' })
  affected_products: unknown[];

  @Column({ type: 'simple-json', default: '[]' })
  affected_customers: unknown[];

  @Column({ length: 50, default: 'open' })
  investigation_status: 'open' | 'in_progress' | 'completed' | 'on_hold';

  @Column({ type: 'text', default: '' })
  root_cause: string;

  @Column({ type: 'text', default: '' })
  immediate_actions: string;

  @Column({ type: 'text', default: '' })
  long_term_corrective_action: string;

  @Column({ type: Date, nullable: true })
  containment_start_date: Date | null;

  @Column({ type: Date, nullable: true })
  containment_end_date: Date | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  estimated_loss: number;

  @Column({ length: 10, default: 'USD' })
  currency: string;

  @Column({ type: 'simple-json', default: '{}' })
  related_ncrs: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  related_inspection: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  related_capa: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  evidence_documents: Record<string, unknown>;

  @Column({ type: Date, nullable: true })
  closed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}