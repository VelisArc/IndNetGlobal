import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity.js';

@Entity('documents')
export class Document {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  org_id: string;

  @Column()
  name: string;

  @Column()
  doc_type: string; // gst, pan, cin, iec, certificate, mou, nda, quotation, invoice, packing_list, challan, datasheet

  @Column({ nullable: true })
  file_url: string;

  @Column({ nullable: true })
  file_size: string;

  @Column({ default: 'active' })
  status: string; // active, expired, pending_review, archived

  @Column({ nullable: true })
  expiry_date: string;

  @Column({ nullable: true })
  uploaded_by: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column('int', { default: 1 })
  version: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: any;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'org_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;
}
