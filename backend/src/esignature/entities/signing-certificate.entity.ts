import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('signing_certificates')
@Index(['organizationId'])
@Index(['ownerId'])
@Index(['expiresAt'])
export class SigningCertificate {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'owner_id' })
  ownerId!: string;

  @Column()
  subjectName!: string;

  @Column({ name: 'issuer_name' })
  issuerName!: string;

  @Column({ name: 'serial_number' })
  serialNumber!: string;

  @Column('text')
  thumbprint!: string;

  @Column({ name: 'not_before', type: Date })
  notBefore!: Date;

  @Column({ name: 'expires_at', type: Date })
  expiresAt!: Date;

  @Column({ name: 'is_qualified', default: false })
  isQualified!: boolean;

  @Column({ name: 'certificate_pem', type: 'text' })
  certificatePem!: string;

  @Column({ name: 'private_key_encrypted', type: 'text' })
  privateKeyEncrypted!: string;

  @Column({ name: 'revoked', default: false })
  revoked!: boolean;

  @Column({ name: 'revoked_at', type: Date, nullable: true })
  revokedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
