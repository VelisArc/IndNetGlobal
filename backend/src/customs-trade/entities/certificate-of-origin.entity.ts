import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type OriginCertificateStatus = 'draft' | 'issued' | 'verified' | 'expired' | 'rejected';

@Entity('customs_origin_certificates')
@Index(['organizationId'])
@Index(['organizationId', 'declarationId'])
@Index(['organizationId', 'certificateNumber'], { unique: true })
export class CertificateOfOrigin {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'declaration_id' })
  declarationId!: string;

  @Column({ name: 'certificate_number', length: 60 })
  certificateNumber!: string;

  @Column({ name: 'issuing_authority', length: 200 })
  issuingAuthority!: string;

  @Column({ name: 'issuing_country', length: 80 })
  issuingCountry!: string;

  @Column({ name: 'issue_date', type: Date })
  issueDate!: string;

  @Column({ name: 'expiry_date', type: Date })
  expiryDate!: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: OriginCertificateStatus;

  @Column({ name: 'verified_by', length: 100, nullable: true })
  verifiedBy?: string | null;

  @Column({ name: 'verified_at', type: Date, nullable: true })
  verifiedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
