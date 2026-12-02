import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

@Entity('document_extractions')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'document_type'])
@Index(['organization_id', 'created_at'])
export class DocumentExtraction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  document_name: string;

  @Column({ length: 100 })
  document_type: string; // 'invoice', 'purchase_order', 'receipt', 'contract', 'certificate', 'bill_of_lading', 'customs_declaration'

  @Column({ length: 500, nullable: true })
  file_url: string;

  @Column({ type: 'simple-json', default: '{}' })
  extracted_fields: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  confidence_scores: Record<string, any>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  overall_confidence: number;

  @Column({ type: 'simple-json', default: '[]' })
  line_items: any[];

  @Column({ length: 20, default: 'pending' })
  status: string; // 'pending', 'processing', 'completed', 'failed', 'review_required'

  @Column({ type: 'simple-json', default: '[]' })
  errors: any[];

  @Column({ type: 'uuid', nullable: true })
  reviewed_by: string;

  @Column({ type: Date, nullable: true })
  reviewed_at: Date;

  @Column({ type: 'text', nullable: true })
  review_notes: string;

  @Column({ type: 'simple-json', default: '{}' })
  processing_metadata: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}