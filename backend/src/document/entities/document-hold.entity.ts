import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('document_holds')
@Index('UQ_document_hold_request', ['organization_id', 'client_request_id'], { unique: true })
@Index('IDX_document_hold_active', ['organization_id', 'document_id', 'released_at'])
@Check('CHK_document_hold_release', '(released_at IS NULL AND released_by IS NULL AND release_reason IS NULL) OR (released_at IS NOT NULL AND released_by IS NOT NULL AND release_reason IS NOT NULL)')
export class DocumentHold {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') document_id: string;
  @Column('uuid') client_request_id: string;
  @Column('text') reason: string;
  @Column('uuid') placed_by: string;
  @CreateDateColumn() created_at: Date;
  @Column({ nullable: true }) released_at: Date;
  @Column('uuid', { nullable: true }) released_by: string;
  @Column('text', { nullable: true }) release_reason: string;
}
